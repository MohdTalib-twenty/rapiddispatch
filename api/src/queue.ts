import {
  CreateQueueCommand,
  DeleteMessageCommand,
  ReceiveMessageCommand,
  SendMessageCommand,
  SQSClient,
} from "@aws-sdk/client-sqs";
import type { BookingEvent } from "./notify.js";

// The rest of the app only knows this interface, not SQS
export interface EventQueue {
  publish(event: BookingEvent): Promise<void>;
  // Waits for messages and calls handle() for each one
  consume(handle: (event: BookingEvent) => Promise<void>): Promise<void>;
}

// Works with ElasticMQ (local) and with real AWS SQS; only the settings differ
export function createSqsQueue(): EventQueue {
  const endpoint = process.env.SQS_ENDPOINT ?? "http://localhost:9324";
  const client = new SQSClient({
    region: process.env.AWS_REGION ?? "ap-south-1",
    endpoint,
    useQueueUrlAsEndpoint: false, // always call the endpoint above
    // ElasticMQ accepts any keys. Real AWS would use an IAM role instead.
    credentials: { accessKeyId: "local", secretAccessKey: "local" },
  });

  // Creating a queue that already exists just returns its URL
  async function queueUrl(): Promise<string> {
    const result = await client.send(new CreateQueueCommand({ QueueName: "booking-events" }));
    return result.QueueUrl!;
  }

  return {
    async publish(event) {
      await client.send(
        new SendMessageCommand({ QueueUrl: await queueUrl(), MessageBody: JSON.stringify(event) }),
      );
    },

    async consume(handle) {
      const url = await queueUrl();
      while (true) {
        // Long polling: wait up to 20 seconds for a message
        const { Messages = [] } = await client.send(
          new ReceiveMessageCommand({ QueueUrl: url, WaitTimeSeconds: 20, MaxNumberOfMessages: 10 }),
        );
        for (const message of Messages) {
          try {
            await handle(JSON.parse(message.Body!));
            // Delete only after success; otherwise the message comes back later
            await client.send(
              new DeleteMessageCommand({ QueueUrl: url, ReceiptHandle: message.ReceiptHandle }),
            );
          } catch (error) {
            console.error("Could not handle message, it will be retried", error);
          }
        }
      }
    },
  };
}
