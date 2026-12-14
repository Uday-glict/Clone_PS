import amqp from "amqplib";
import { env } from "../../config/env";

export async function createRabbitConnection() {
  const conn = await amqp.connect(env.RABBITMQ_URL || "");
  const channel = await conn.createChannel();
  return { conn, channel };
}