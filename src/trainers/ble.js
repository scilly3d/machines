// The base for machines on Bluetooth Low Energy, through Web Bluetooth (Chrome on Android, desktop Chrome; not
// Safari or Firefox). Web Bluetooth needs a secure page (https, or localhost) and a tap to start pairing.
//
// An adapter says which devices it can drive (static bluetooth and static score) and what to listen to (setup).
import { Trainer } from './trainer.js';

// '0000xxxx-0000-1000-8000-00805f9b34fb' for a 16-bit SIG number; full UUIDs lowercased.
export function uuid(u) {
  if (typeof u === 'number') return `0000${u.toString(16).padStart(4, '0')}-0000-1000-8000-00805f9b34fb`;
  return String(u).toLowerCase();
}

export class BleTrainer extends Trainer {
  // What navigator.bluetooth.requestDevice needs to offer this machine in the chooser, and to let us open it:
  // filters pick devices to list, optionalServices are other services we will read.
  static bluetooth = { filters: [], optionalServices: [] };

  // How well this adapter fits a device, given the full UUIDs of its primary services and its name. 0 is "can't".
  // A machine-specific adapter scores above the generic standard it builds on, so it wins when both fit.
  static score(_services, _name) { return 0; }

  constructor(device, opts) {
    super(opts);
    this.device = device;
    this.name = device?.name || this.constructor.label;
    this._onDisconnect = () => this.recover();
    this.pause = (s) => new Promise((r) => setTimeout(r, s * 1000)); // tests put their own in
  }

  // The link dropped and nobody asked it to. Keep trying for five minutes, in state 'reconnecting', with the same trainer and everybody who listens to it;
  // then give up ('disconnected'). Web Bluetooth needs no new tap for a device already picked.
  async recover() {
    if (this.recovering || this.leaving) return;
    this.recovering = true;
    this.setState('reconnecting');
    for (let waited = 0, wait = 1; waited < 300 && !this.leaving; waited += wait, wait = Math.min(8, wait * 2)) {
      await this.pause(wait);
      if (this.leaving) break;
      try {
        // Android can leave a connect() hanging when the machine is out of reach or asleep.
        const server = await Promise.race([this.device.gatt.connect(), this.pause(15).then(() => { throw new Error('no answer'); })]);
        if (this.leaving) { server.disconnect?.(); break; }
        this.server = server;
        await this.setup(server);
        if (server.connected === false) throw new Error('lost again');
        this.recovering = false;
        this.setState('connected');
        return;
      } catch (e) { console.warn(`${this.name}: still trying to reach it`, e?.message); try { this.device.gatt.disconnect(); } catch { /* it was not there */ } }
    }
    this.recovering = false;
    this.setState('disconnected');
  }

  async connect() {
    this.leaving = false;
    this.setState('connecting');
    this.device.addEventListener?.('gattserverdisconnected', this._onDisconnect);
    const server = this.device.gatt.connected ? this.device.gatt : await this.device.gatt.connect();
    this.server = server;
    await this.setup(server);
    this.setState('connected');
    return this;
  }

  async disconnect() {
    this.leaving = true;
    this.device.removeEventListener?.('gattserverdisconnected', this._onDisconnect);
    if (this.device.gatt?.connected) this.device.gatt.disconnect();
    this.setState('disconnected');
  }

  // Override: find the characteristics and subscribe to them.
  async setup(_server) {}

  // The characteristic, or null if the device has no such service or characteristic.
  async characteristic(service, characteristic) {
    try {
      const s = await this.server.getPrimaryService(uuid(service));
      return await s.getCharacteristic(uuid(characteristic));
    } catch (e) {
      if (e?.name === 'NotFoundError') return null;
      throw e;
    }
  }

  // Subscribe to a characteristic's notifications; handler gets each value as a DataView. Returns false if the
  // device does not have it.
  async subscribe(service, characteristic, handler) {
    const ch = await this.characteristic(service, characteristic);
    if (!ch) return false;
    const name = uuid(characteristic);
    ch.addEventListener('characteristicvaluechanged', (e) => {
      const view = e.target.value;
      this.emit('raw', { characteristic: name, bytes: new Uint8Array(view.buffer.slice(view.byteOffset, view.byteOffset + view.byteLength)) });
      try { handler(view); } catch (err) { console.warn(`${this.constructor.name}: could not read ${name}`, err); }
    });
    await ch.startNotifications();
    return true;
  }
}
