export interface TrainerData {
  watts: number;
  cadence: number;
  speedKmh: number;
}

const FTMS_SERVICE_UUID = 0x1826;
const INDOOR_BIKE_DATA_UUID = 0x2ad2;
const FITNESS_MACHINE_CONTROL_POINT_UUID = 0x2ad9;

export class SmartTrainerController {
  private device: any = null;
  private controlPoint: any = null;

  async connect(onData: (data: TrainerData) => void): Promise<boolean> {
    try {
      const nav = navigator as any;
      if (!nav.bluetooth) {
        alert('Web Bluetooth is not supported in this browser. Please use Google Chrome or Edge.');
        return false;
      }

      this.device = await nav.bluetooth.requestDevice({
        filters: [{ services: [FTMS_SERVICE_UUID] }],
      });

      const server = await this.device.gatt?.connect();
      const service = await server?.getPrimaryService(FTMS_SERVICE_UUID);

      const dataChar = await service?.getCharacteristic(INDOOR_BIKE_DATA_UUID);
      await dataChar?.startNotifications();
      dataChar?.addEventListener('characteristicvaluechanged', (event: any) => {
        const value: DataView | undefined = event.target?.value;
        if (value) {
          const parsed = this.parseIndoorBikeData(value);
          onData(parsed);
        }
      });

      this.controlPoint = (await service?.getCharacteristic(FITNESS_MACHINE_CONTROL_POINT_UUID)) || null;
      if (this.controlPoint) {
        await this.controlPoint.writeValue(new Uint8Array([0x00]));
      }

      return true;
    } catch (error) {
      console.error('Bluetooth connection failed:', error);
      return false;
    }
  }

  private parseIndoorBikeData(data: DataView): TrainerData {
    const flags = data.getUint16(0, true);
    let offset = 2;
    let speedKmh = 0;
    let cadence = 0;
    let watts = 0;

    if ((flags & 1) === 0) {
      speedKmh = data.getUint16(offset, true) * 0.01;
      offset += 2;
    }
    if (flags & (1 << 1)) offset += 2;
    if (flags & (1 << 2)) {
      cadence = data.getUint16(offset, true) * 0.5;
      offset += 2;
    }
    if (flags & (1 << 3)) offset += 2;
    if (flags & (1 << 4)) offset += 3;
    if (flags & (1 << 5)) offset += 2;
    if (flags & (1 << 6)) {
      watts = data.getInt16(offset, true);
    }

    return { watts, cadence, speedKmh };
  }

  async setGradeResistance(gradePercent: number) {
    if (!this.controlPoint) return;
    const buffer = new ArrayBuffer(7);
    const view = new DataView(buffer);
    view.setUint8(0, 0x11);
    view.setInt16(1, 0, true);
    view.setInt16(3, Math.round(gradePercent * 100), true);
    view.setUint8(5, 40);
    view.setUint8(6, 51);

    try {
      await this.controlPoint.writeValue(buffer);
    } catch {
      // Ignore write-in-progress collisions
    }
  }
}

export function calculateVirtualSpeed(watts: number, gradePercent: number, riderMassKg = 75): number {
  const g = 9.81;
  const slope = gradePercent / 100;
  const crr = 0.004;
  const rho = 1.225;
  const cda = 0.32;

  let v = 5;
  for (let i = 0; i < 10; i++) {
    const fGravity = riderMassKg * g * Math.sin(Math.atan(slope));
    const fRolling = riderMassKg * g * Math.cos(Math.atan(slope)) * crr;
    const fAero = 0.5 * rho * cda * v * v;
    const fTotal = fGravity + fRolling + fAero;
    v = Math.max(0, watts / Math.max(fTotal, 1));
  }
  return v * 3.6;
}
