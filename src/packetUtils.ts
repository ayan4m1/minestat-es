import {
  decode as varintDecode,
  encode as varintEncode,
  encodingLength as varintEncodingLength
} from 'varint';

export const createPacket = (id: number, payload: Buffer): Buffer =>
  Buffer.concat([
    Buffer.from(varintEncode(encodingLength(id) + payload.length)),
    Buffer.from(varintEncode(id)),
    payload
  ]);

export const encode = varintEncode;

export const encodingLength = varintEncodingLength;

/**
 * Decode a varint, returning null if the buffer ends before the varint does.
 *
 * @param data Buffer to read from
 * @param offset Offset to begin reading at
 * @returns Decoded value and number of bytes consumed, or null
 */
export const decodeVarint = (
  data: Buffer,
  offset: number = 0
): { value: number; bytes: number } | null => {
  try {
    const value = varintDecode(data, offset);

    return { value, bytes: varintDecode.bytes ?? 0 };
  } catch {
    return null;
  }
};

/**
 * Determine whether the buffer contains at least one full length-prefixed packet.
 *
 * @param data Buffer received so far
 * @returns True if the first packet in the buffer is complete
 */
export const isCompletePacket = (data: Buffer): boolean => {
  const length = decodeVarint(data);

  return length !== null && data.length >= length.bytes + length.value;
};

/**
 * Wrap a length-prefixed payload in a status response packet (id 0).
 *
 * @param data Payload bytes, prefixed with their length as a varint
 * @returns Complete packet
 */
export const padData = (data: Buffer): Buffer =>
  createPacket(
    0,
    Buffer.concat([Buffer.from(varintEncode(data.byteLength)), data])
  );
