/**
 * Escritor binario NBT compacto sin dependencias pesadas.
 * Soporta Big-Endian (Java: .nbt, .schem, .litematic) y Little-Endian (Bedrock: .mcstructure).
 */

export const TAG = {
  END: 0,
  BYTE: 1,
  SHORT: 2,
  INT: 3,
  LONG: 4,
  FLOAT: 5,
  DOUBLE: 6,
  BYTE_ARRAY: 7,
  STRING: 8,
  LIST: 9,
  COMPOUND: 10,
  INT_ARRAY: 11,
  LONG_ARRAY: 12
} as const;

export class BinaryNbtWriter {
  private buf: Uint8Array;
  private view: DataView;
  private offset = 0;
  private readonly littleEndian: boolean;
  private readonly encoder = new TextEncoder();

  constructor(littleEndian = false, initialCapacity = 65536) {
    this.littleEndian = littleEndian;
    this.buf = new Uint8Array(initialCapacity);
    this.view = new DataView(this.buf.buffer);
  }

  private ensure(extra: number) {
    if (this.offset + extra <= this.buf.length) return;
    let nextLen = this.buf.length * 2;
    while (nextLen < this.offset + extra) nextLen *= 2;
    const next = new Uint8Array(nextLen);
    next.set(this.buf);
    this.buf = next;
    this.view = new DataView(this.buf.buffer);
  }

  writeByte(val: number) {
    this.ensure(1);
    this.view.setInt8(this.offset, val);
    this.offset += 1;
  }

  writeUByte(val: number) {
    this.ensure(1);
    this.view.setUint8(this.offset, val);
    this.offset += 1;
  }

  writeShort(val: number) {
    this.ensure(2);
    this.view.setInt16(this.offset, val, this.littleEndian);
    this.offset += 2;
  }

  writeUShort(val: number) {
    this.ensure(2);
    this.view.setUint16(this.offset, val, this.littleEndian);
    this.offset += 2;
  }

  writeInt(val: number) {
    this.ensure(4);
    this.view.setInt32(this.offset, val, this.littleEndian);
    this.offset += 4;
  }

  writeLong(big: bigint) {
    this.ensure(8);
    this.view.setBigInt64(this.offset, big, this.littleEndian);
    this.offset += 8;
  }

  writeStringPayload(str: string) {
    const bytes = this.encoder.encode(str);
    this.writeUShort(bytes.length);
    this.ensure(bytes.length);
    this.buf.set(bytes, this.offset);
    this.offset += bytes.length;
  }

  writeTagHeader(tagType: number, name: string) {
    this.writeUByte(tagType);
    this.writeStringPayload(name);
  }

  beginRootCompound(name = '') {
    this.writeTagHeader(TAG.COMPOUND, name);
  }

  endCompound() {
    this.writeUByte(TAG.END);
  }

  tagInt(name: string, val: number) {
    this.writeTagHeader(TAG.INT, name);
    this.writeInt(val);
  }

  tagShort(name: string, val: number) {
    this.writeTagHeader(TAG.SHORT, name);
    this.writeShort(val);
  }

  tagLong(name: string, val: bigint) {
    this.writeTagHeader(TAG.LONG, name);
    this.writeLong(val);
  }

  tagString(name: string, val: string) {
    this.writeTagHeader(TAG.STRING, name);
    this.writeStringPayload(val);
  }

  tagByteArray(name: string, arr: Uint8Array) {
    this.writeTagHeader(TAG.BYTE_ARRAY, name);
    this.writeInt(arr.length);
    this.ensure(arr.length);
    this.buf.set(arr, this.offset);
    this.offset += arr.length;
  }

  tagIntArray(name: string, arr: Int32Array | number[]) {
    this.writeTagHeader(TAG.INT_ARRAY, name);
    this.writeInt(arr.length);
    for (let i = 0; i < arr.length; i++) {
      this.writeInt(arr[i]);
    }
  }

  tagLongArray(name: string, arr: BigInt64Array | bigint[]) {
    this.writeTagHeader(TAG.LONG_ARRAY, name);
    this.writeInt(arr.length);
    for (let i = 0; i < arr.length; i++) {
      this.writeLong(arr[i]);
    }
  }

  beginCompound(name: string) {
    this.writeTagHeader(TAG.COMPOUND, name);
  }

  beginList(name: string, elemType: number, length: number) {
    this.writeTagHeader(TAG.LIST, name);
    this.writeUByte(elemType);
    this.writeInt(length);
  }

  toUint8Array(): Uint8Array {
    return this.buf.slice(0, this.offset);
  }
}
