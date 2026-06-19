import mongoose from "mongoose";

import { config } from "../configs/app.config";

const connectDatabase = async () => {
  try {
    if (!config.MONGO_URI) {
      console.warn(
        "MONGO_URI is not configured; starting without MongoDB. Safety demo uses durable local store.",
      );
      return;
    }

    await mongoose.connect(config.MONGO_URI, {
      serverApi: {
        version: "1",
        strict: true,
        deprecationErrors: true,
      },
    });

    await mongoose.connection.db?.admin().command({ ping: 1 });

    console.log("You successfully connected to MongoDB!");
  } catch (error) {
    console.log("Error connecting to MongoDB Database! ", error);

    if (process.env.SAFETY_ALLOW_MONGO_FALLBACK !== "false") {
      console.warn(
        "Continuing without MongoDB because SAFETY_ALLOW_MONGO_FALLBACK is enabled.",
      );
      return;
    }

    process.exit(1);
  }
};

export default connectDatabase;
