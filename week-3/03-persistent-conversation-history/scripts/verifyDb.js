import mongoose from "mongoose";
import { config } from "../src/config/env.js";
import { connectDB, disconnectDB } from "../src/config/db.js";
import { Conversation } from "../src/models/Conversation.js";
import { Message } from "../src/models/Message.js";

async function inspectDatabase() {
  await connectDB(config.mongodbUri);
  await Promise.all([Conversation.syncIndexes(), Message.syncIndexes()]);

  const db = mongoose.connection.db;
  const collections = await db.listCollections().toArray();
  const collectionNames = collections.map((c) => c.name).sort();

  const conversationIndexes = await Conversation.collection.indexes();
  const messageIndexes = await Message.collection.indexes();

  const conversations = await Conversation.find({})
    .sort({ updatedAt: -1, _id: 1 })
    .lean();

  const messagesByConversation = {};
  for (const conv of conversations) {
    const msgs = await Message.find({ conversationId: conv._id })
      .sort({ createdAt: 1, _id: 1 })
      .lean();
    messagesByConversation[conv._id] = msgs.map((m) => ({
      _id: String(m._id),
      conversationId: m.conversationId,
      role: m.role,
      contentPreview:
        m.content.length > 90 ? `${m.content.slice(0, 90)}...` : m.content,
      createdAt: m.createdAt?.toISOString?.() || m.createdAt,
      updatedAt: m.updatedAt?.toISOString?.() || m.updatedAt,
    }));
  }

  console.log("=== MongoDB Database Verification (Credentials Redacted) ===");
  console.log("Database name:", db.databaseName);
  console.log("Collections:", JSON.stringify(collectionNames));
  console.log("\n--- Conversation Indexes ---");
  console.log(JSON.stringify(conversationIndexes, null, 2));
  console.log("\n--- Message Indexes ---");
  console.log(JSON.stringify(messageIndexes, null, 2));
  console.log(`\n--- Conversations (${conversations.length}) ---`);
  console.log(
    JSON.stringify(
      conversations.map((c) => ({
        _id: c._id,
        title: c.title,
        titleLength: c.title.length,
        createdAt: c.createdAt?.toISOString?.() || c.createdAt,
        updatedAt: c.updatedAt?.toISOString?.() || c.updatedAt,
      })),
      null,
      2
    )
  );
  console.log("\n--- Messages by Conversation ---");
  console.log(JSON.stringify(messagesByConversation, null, 2));

  await disconnectDB();
}

inspectDatabase().catch(async (error) => {
  console.error("Database verification failed:", error?.message || error);
  await disconnectDB();
  process.exit(1);
});
