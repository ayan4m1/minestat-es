import { decode as varintDecode } from 'varint';

import {
  createPacket,
  decodeVarint,
  isCompletePacket,
  padData
} from './packetUtils';

// Wrap the real varint decoder so individual tests can alter its behavior
jest.mock('varint', () => {
  const actual = jest.requireActual<typeof import('varint')>('varint');
  const decode = jest.fn((buf: Uint8Array | number[], offset?: number) => {
    const value = actual.decode(buf, offset);

    decode.bytes = actual.decode.bytes;

    return value;
  }) as jest.Mock & { bytes: number | undefined };

  return { ...actual, decode };
});

/**
 * The mocked varint decoder, including the mutable byte counter it exposes.
 */
const mockDecode = varintDecode as unknown as jest.Mock & {
  bytes: number | undefined;
};

describe('decodeVarint', () => {
  beforeEach(() => jest.clearAllMocks());

  it('decodes a multi-byte varint', () => {
    expect(decodeVarint(Buffer.from([0xf5, 0x05]))).toEqual({
      value: 757,
      bytes: 2
    });
  });

  it('returns null when the buffer ends before the varint does', () => {
    expect(decodeVarint(Buffer.from([0x80]))).toBeNull();
  });

  it('falls back to zero bytes when varint reports no byte count', () => {
    mockDecode.mockImplementationOnce(() => {
      mockDecode.bytes = undefined;

      return 757;
    });

    expect(decodeVarint(Buffer.from([0xf5, 0x05]))).toEqual({
      value: 757,
      bytes: 0
    });
  });
});

describe('createPacket', () => {
  it('prefixes the packet with its own length', () => {
    const packet = createPacket(0, Buffer.from([0x01, 0x02]));

    // [length 3][id 0][payload]
    expect(packet).toEqual(Buffer.from([0x03, 0x00, 0x01, 0x02]));
  });

  it('handles an empty payload', () => {
    expect(createPacket(0, Buffer.from([]))).toEqual(Buffer.from([0x01, 0x00]));
  });

  it('counts a multi-byte id toward the length', () => {
    const packet = createPacket(300, Buffer.from([0xff]));

    // [length 3][id 300 = 2 bytes][payload]
    expect(packet).toEqual(Buffer.from([0x03, 0xac, 0x02, 0xff]));
  });

  it('encodes a length which does not fit in one byte', () => {
    const payload = Buffer.alloc(300, 0xab);
    const packet = createPacket(0, payload);

    // [length 301 = 2 bytes][id 0][payload]
    expect(packet.subarray(0, 3)).toEqual(Buffer.from([0xad, 0x02, 0x00]));
    expect(packet.subarray(3)).toEqual(payload);
    expect(packet.byteLength).toBe(303);
  });
});

describe('isCompletePacket', () => {
  beforeEach(() => jest.clearAllMocks());

  it('accepts a whole packet', () => {
    expect(isCompletePacket(createPacket(0, Buffer.from([0x01, 0x02])))).toBe(
      true
    );
  });

  it('accepts a packet followed by the start of another', () => {
    const packet = createPacket(0, Buffer.from([0x01, 0x02]));

    expect(
      isCompletePacket(Buffer.concat([packet, Buffer.from([0x05, 0x00])]))
    ).toBe(true);
  });

  it('rejects a packet missing its final byte', () => {
    const packet = createPacket(0, Buffer.from([0x01, 0x02]));

    expect(isCompletePacket(packet.subarray(0, packet.byteLength - 1))).toBe(
      false
    );
  });

  it('accounts for the bytes used by a multi-byte length prefix', () => {
    const packet = createPacket(0, Buffer.alloc(300, 0xab));

    expect(isCompletePacket(packet)).toBe(true);
    expect(isCompletePacket(packet.subarray(0, packet.byteLength - 1))).toBe(
      false
    );
  });

  it('rejects an empty buffer', () => {
    expect(isCompletePacket(Buffer.from([]))).toBe(false);
  });

  it('rejects a buffer holding only an unterminated length prefix', () => {
    expect(isCompletePacket(Buffer.from([0x80]))).toBe(false);
  });
});

describe('padData', () => {
  beforeEach(() => jest.clearAllMocks());

  it('wraps the payload in a status response packet', () => {
    const packet = padData(Buffer.from('hi'));

    // [length 4][id 0][payload length 2][payload]
    expect(packet).toEqual(Buffer.from([0x04, 0x00, 0x02, 0x68, 0x69]));
  });

  it('produces a complete packet', () => {
    expect(isCompletePacket(padData(Buffer.from('hi')))).toBe(true);
  });

  it('prefixes the payload with its length in bytes, not characters', () => {
    const payload = Buffer.from('héllo');
    const packet = padData(payload);

    expect(payload.byteLength).toBe(6);
    // [length 8][id 0][payload length 6][payload]
    expect(packet.subarray(0, 3)).toEqual(Buffer.from([0x08, 0x00, 0x06]));
    expect(packet.subarray(3)).toEqual(payload);
  });

  it('wraps a payload whose length needs a multi-byte prefix', () => {
    const payload = Buffer.alloc(300, 0xab);
    const packet = padData(payload);

    // [length 303 = 2 bytes][id 0][payload length 300 = 2 bytes][payload]
    expect(packet.subarray(0, 5)).toEqual(
      Buffer.from([0xaf, 0x02, 0x00, 0xac, 0x02])
    );
    expect(packet.subarray(5)).toEqual(payload);
    expect(isCompletePacket(packet)).toBe(true);
  });
});
