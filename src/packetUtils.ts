import varint from 'varint';

/* eslint-disable import-x/no-named-as-default-member */
const {
  decode: varintDecode,
  encode: varintEncode,
  encodingLength: varintEncodingLength
} = varint;
/* eslint-enable import-x/no-named-as-default-member */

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

    return { value, bytes: varintDecode.bytes };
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
 * Wrap a string payload in a status response packet (id 0).
 *
 * @param data UTF-8 string payload
 * @returns Complete packet
 */
export const padData = (data: Buffer): Buffer =>
  createPacket(
    0,
    Buffer.concat([Buffer.from(varintEncode(data.byteLength)), data])
  );
