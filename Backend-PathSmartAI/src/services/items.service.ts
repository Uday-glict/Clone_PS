import { createItem, findItemById } from "../repositories";
import { env } from "../config/env";
import { initEventBroker } from "../events";

let initialized = false;
let producer: Awaited<ReturnType<typeof initEventBroker>>["producer"] | null = null;

async function ensureEvents() {
  if (!initialized) {
    const broker = await initEventBroker();
    producer = broker.producer;
    initialized = true;
  }
}

export async function createItemService(data: { name: string }) {
  const item = await createItem(data);
  await ensureEvents();
  if (env.EVENT_BROKER !== "none" && producer) await producer.publish("item.created", { id: item.id, name: item.name });
  return item;
}

export async function getItemByIdService(id: string) {
  return findItemById(id);
}