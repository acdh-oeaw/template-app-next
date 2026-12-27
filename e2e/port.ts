import { createServer, type Server } from "node:net";

function listen(port: number): Promise<Server> {
	return new Promise((resolve, reject) => {
		const server = createServer();
		server.once("error", reject);
		server.listen(port, () => {
			resolve(server);
		});
	});
}

async function isFree(port: number): Promise<boolean> {
	try {
		const server = await listen(port);
		server.close();
		return true;
	} catch {
		return false;
	}
}

/** Finds a free port for the app, where the next port is free as well, for `e2e/matomo-server.ts`. */
export async function findFreePort(): Promise<number> {
	for (;;) {
		const server = await listen(0);
		const address = server.address();
		server.close();

		if (address != null && typeof address === "object" && (await isFree(address.port + 1))) {
			return address.port;
		}
	}
}
