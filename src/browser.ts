import { getResolver } from './utils';
import { AddressOpts, QueryProtocols, ServerInfo } from './types';

/**
 * Open a TCP socket to query Minecraft server status.
 *
 * SRV lookups are not available in the browser, so an address and port
 * must always be supplied.
 *
 * @param options Address, port, and query options.
 * @returns Server information.
 */
export async function fetchServerInfo(
  options: AddressOpts
): Promise<ServerInfo> {
  if ('hostname' in (options ?? {})) {
    throw new Error(
      'The hostname option requires DNS and is not supported in the browser; pass address and port instead'
    );
  }

  if (!options?.address || !Number.isInteger(options.port)) {
    throw new Error('Both address and port options are required');
  }

  return getResolver(
    options.address,
    options.port,
    options.protocol,
    options.timeout,
    options.ping
  );
}

export { QueryProtocols, ServerInfo };
