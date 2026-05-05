export type GoTempleCenter = {
  name: string;
  url: string;
  locationHint: string;
  synthesizedRating: string;
  summary: string;
};

export type GoTemplePlan = {
  finalRecommendation: string;
  centers: GoTempleCenter[];
};
