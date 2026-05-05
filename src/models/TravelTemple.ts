import mongoose, { Schema, Model, Document, Types } from "mongoose";

export interface ITravelTemple {
  userId: Types.ObjectId;
  name: string;
  url: string;
  locationHint: string;
  synthesizedRating: string;
  summary: string;
  searchQuery: string;
  savedAt: Date;
}

export interface ITravelTempleDocument extends ITravelTemple, Document {
  _id: Types.ObjectId;
}

const TravelTempleSchema = new Schema<ITravelTempleDocument>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true },
    url: { type: String, required: true, trim: true },
    locationHint: { type: String, default: "" },
    synthesizedRating: { type: String, default: "" },
    summary: { type: String, default: "" },
    searchQuery: { type: String, default: "" },
    savedAt: { type: Date, default: () => new Date(), index: true },
  },
  { collection: "travelTemples" }
);

TravelTempleSchema.index({ userId: 1, url: 1 }, { unique: true });

if (mongoose.models.TravelTemple) {
  delete mongoose.models.TravelTemple;
}

const TravelTemple: Model<ITravelTempleDocument> =
  mongoose.model<ITravelTempleDocument>("TravelTemple", TravelTempleSchema);

export default TravelTemple;
