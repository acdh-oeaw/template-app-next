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

/** Finds a port for the app, where the next ports are free as well, for the servers that tests start next to it. */
export async function findFreePort(count: number): Promise<number> {
	for (;;) {
		const server = await listen(0);
		const address = server.address();
		server.close();

		if (address != null && typeof address === "object") {
			const { port } = address;
			const others = Array.from({ length: count - 1 }, (_, index) => port + index + 1);

			if ((await Promise.all(others.map((other) => isFree(other)))).every(Boolean)) {
				return port;
			}
		}
	}
}
