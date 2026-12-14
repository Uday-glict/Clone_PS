export type EventKey = "item.created" | "item.updated" | "item.deleted";

export type EventPayloads = {
  "item.created": { id: string; name: string };
  "item.updated": { id: string; name?: string };
  "item.deleted": { id: string };
};