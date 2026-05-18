import mongoose from "mongoose";

export const connectDb = async function () {
  await mongoose.connect(`${process.env.MONGO_URI}/${process.env.DB_NAME}`);
  console.log("connected to db successfully");
};
