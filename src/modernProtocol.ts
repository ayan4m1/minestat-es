import { QueryProtocol } from './protocol';
import { createPacket, decodeVarint, encode } from './packetUtils';
import { ModernServerResponse, ServerInfo, TextComponent } from './types';

const protocolVersion = 757;

export const buildMotd = (description?: TextComponent): string => {
  if (description === undefined || description === null) {
    return '';
  }

  if (typeof description !== 'object') {
    return String(description);
  }

  if (Array.isArray(description)) {
    return description.map((component) => buildMotd(component)).join('');
  }

  // a component's own text is rendered before its children
  return (
    (description.text ?? '') +
    (description.extra ?? []).map((component) => buildMotd(component)).join('')
  );
};

export class ModernQueryProtocol implements QueryProtocol {
  handshakePacket(address: string, port: number): Buffer {
    const portBuffer = Buffer.alloc(2);

    portBuffer.writeUInt16BE(port);

    const handshake = createPacket(
      0,
      Buffer.concat([
        Buffer.from(encode(protocolVersion)),
        Buffer.from(encode(Buffer.byteLength(address))),
        Buffer.from(address),
        portBuffer,
        Buffer.from(encode(1))
      ])
    );
    const request = createPacket(0, Buffer.alloc(0));

    return Buffer.concat([handshake, request]);
  }

  pingPacket(): Buffer {
    const pingBuffer = Buffer.alloc(8);

    // value supplied to server does not matter
    pingBuffer.writeUint32BE(0);

    return createPacket(1, pingBuffer);
  }

  parse(response?: Buffer): ServerInfo {
    if (!response?.length) {
      return {
        online: false,
        error: new Error('Got empty reply from Minecraft server!')
      };
    }

    // packet length, packet id, then string length, all varints
    const length = decodeVarint(response);
    const packetId = length && decodeVarint(response, length.bytes);
    const stringLength =
      packetId && decodeVarint(response, length.bytes + packetId.bytes);

    if (!stringLength || packetId.value !== 0) {
      return {
        online: false,
        error: new Error('Got invalid reply from Minecraft server!')
      };
    }

    const start = length.bytes + packetId.bytes + stringLength.bytes;
    const payload = response.subarray(start, start + stringLength.value);

    try {
      const result = JSON.parse(
        payload.toString('utf-8')
      ) as unknown as ModernServerResponse;

      return {
        online: true,
        players: result.players.online,
        maxPlayers: result.players.max,
        version: result.version.name,
        motd: buildMotd(result.description),
        playerInfo: result.players.sample
      };
    } catch (error) {
      if (error instanceof Error) {
        return {
          online: false,
          error
        };
      } else {
        return { online: false };
      }
    }
  }
}
