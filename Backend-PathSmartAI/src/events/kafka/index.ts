import { Kafka, logLevel } from "kafkajs";
import { env } from "../../config/env";

let kafka: Kafka | null = null;

export function getKafka() {
  if (!kafka) {
    kafka = new Kafka({ brokers: env.KAFKA_BROKER_URL ? [env.KAFKA_BROKER_URL] : [], logLevel: logLevel.NOTHING });
  }
  return kafka;
}

export async function createKafkaProducer() {
  const producer = getKafka().producer();
  await producer.connect();
  return producer;
}

export async function createKafkaConsumer(groupId: string) {
  const consumer = getKafka().consumer({ groupId });
  await consumer.connect();
  return consumer;
}