import { readFileSync } from 'fs';

import { padData } from './packetUtils';
import { ModernServerResponse } from './types';
import { buildMotd, ModernQueryProtocol } from './modernProtocol';

const emptyData = [undefined, Buffer.from([])];
const validData = readFileSync('./test/valid.json');
const invalidData = [
  readFileSync('./test/invalid.json'),
  readFileSync('./test/empty.json')
];

describe('ModernQueryProtocol', () => {
  const address = '1.2.3.4';
  const port = 22565;
  const protocol = new ModernQueryProtocol();

  it('can generate a handshake packet', () => {
    const packet = protocol.handshakePacket(address, port);

    expect(packet).toBeInstanceOf(Buffer);
    expect(packet.byteLength).toBeGreaterThan(0);
  });

  it('encodes the hostname length in UTF-8 bytes', () => {
    const host = 'm�necraft.example';
    const packet = protocol.handshakePacket(host, port);
    const hostBytes = Buffer.from(host);
    // [length][id 0][protocol 757 = 2 bytes][host length]
    const lengthOffset = 1 + 1 + 2;

    expect(packet[lengthOffset]).toBe(hostBytes.byteLength);
    expect(
      packet.subarray(lengthOffset + 1, lengthOffset + 1 + hostBytes.length)
    ).toEqual(hostBytes);
  });

  it('rejects a packet with an unexpected id', () => {
    const { online, error } = protocol.parse(Buffer.from([0x02, 0x05, 0x00]));

    expect(online).toBeFalsy();
    expect(error).toBeTruthy();
  });

  it('can generate a ping packet', () => {
    const packet = protocol.pingPacket();

    expect(packet).toBeInstanceOf(Buffer);
    expect(packet.byteLength).toBeGreaterThan(0);
  });

  it('can parse a valid response', () => {
    const parsed = JSON.parse(
      validData.toString('utf-8')
    ) as unknown as ModernServerResponse;
    const { online, error, playerInfo } = protocol.parse(padData(validData));

    expect(online).toBeTruthy();
    expect(error).toBeFalsy();
    expect(playerInfo).toEqual(parsed.players.sample);
  });

  it.each(emptyData)('can handle an empty buffer', (data) => {
    const expectedError = new Error('Got empty reply from Minecraft server!');
    const { online, error } = protocol.parse(data);

    expect(online).toBeFalsy();
    expect(error).toEqual(expectedError);
  });

  it.each(invalidData)('can handle invalid data', (data) => {
    const { online, error } = protocol.parse(padData(data));

    expect(online).toBeFalsy();
    expect(error).toBeTruthy();
  });

  it('handles a non-Error thrown while parsing', () => {
    const parseSpy = jest.spyOn(JSON, 'parse').mockImplementationOnce(() => {
      throw 'not an error';
    });

    try {
      const result = protocol.parse(padData(validData));

      expect(result).toEqual({ online: false });
    } finally {
      parseSpy.mockRestore();
    }
  });
});

describe('buildMotd', () => {
  it('can perform simple MOTD building', () => {
    const text = 'Hello World';

    expect(buildMotd({ text })).toEqual(text);
  });

  it('can perform simple recursion', () => {
    const desc = {
      extra: [
        {
          extra: [
            {
              extra: [
                {
                  text: '1'
                }
              ],
              text: '2'
            }
          ],
          text: '3'
        }
      ],
      text: '4'
    };

    expect(buildMotd(desc)).toEqual('4321');
  });

  it('handles a plain string description', () => {
    expect(buildMotd('A Minecraft Server')).toEqual('A Minecraft Server');
  });

  it('handles components without text and string extras', () => {
    const desc = {
      extra: ['Hello', { text: ' ', extra: [{ text: 'World' }] }, '!']
    };

    expect(buildMotd(desc)).toEqual('Hello World!');
  });

  it('handles an array of components', () => {
    expect(buildMotd(['Hello', { text: ' World' }])).toEqual('Hello World');
  });

  it('handles a missing description', () => {
    expect(buildMotd(undefined)).toEqual('');
  });
});
