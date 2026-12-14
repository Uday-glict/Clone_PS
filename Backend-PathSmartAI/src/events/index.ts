import { env } from "../config/env";
import { createKafkaProducer, createKafkaConsumer } from "./kafka/index";
import { createRabbitConnection } from "./rabbitmq/index";
import { EventKey, EventPayloads } from "./types";
import type { ConsumeMessage } from "amqplib";

export type Producer = {
  publish: <K extends EventKey>(key: K, payload: EventPayloads[K]) => Promise<void>;
};

export type Consumer = {
  subscribe: (topic: string, handler: (msg: Buffer) => Promise<void>) => Promise<void>;
};

export async function initEventBroker() {
  if (env.EVENT_BROKER === "kafka") {
    const producer = await createKafkaProducer();
    const consumer = await createKafkaConsumer("svc-group");
    const p: Producer = {
      publish: async (key, payload) => {
        await producer.send({ topic: key, messages: [{ value: JSON.stringify(payload) }] });
      }
    };
    const c: Consumer = {
      subscribe: async (topic, handler) => {
        await consumer.subscribe({ topic, fromBeginning: false });
        await consumer.run({ eachMessage: async ({ message }) => { if (message.value) await handler(message.value); } });
      }
    };
    return { producer: p, consumer: c };
  }
  if (env.EVENT_BROKER === "rabbitmq") {
    const { channel } = await createRabbitConnection();
    const p: Producer = {
      publish: async (key, payload) => {
        await channel.assertExchange(key, "fanout", { durable: true });
        channel.publish(key, "", Buffer.from(JSON.stringify(payload)));
      }
    };
    const c: Consumer = {
      subscribe: async (topic, handler) => {
        await channel.assertExchange(topic, "fanout", { durable: true });
        const q = await channel.assertQueue("", { exclusive: true });
        await channel.bindQueue(q.queue, topic, "");
        await channel.consume(q.queue, async (msg: ConsumeMessage | null) => { if (msg?.content) await handler(msg.content); }, { noAck: true });
      }
    };
    return { producer: p, consumer: c };
  }
  const p: Producer = { publish: async () => {} };
  const c: Consumer = { subscribe: async () => {} };
  return { producer: p, consumer: c };
}