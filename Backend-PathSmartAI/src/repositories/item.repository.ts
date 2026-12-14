import { insertOne, getById, executeProcedure } from "../db/helpers";
import { Item } from "../models";

export async function createItem(data: { name: string }) {
  const rows = await insertOne<Item>("items", { name: data.name });
  return rows[0];
}

export async function findItemById(id: string) {
  return getById<Item>("items", id);
}

export async function createItemViaProcedure(name: string) {
  const rows = await executeProcedure<Item>("items_insert", [name]);
  return rows[0];
}