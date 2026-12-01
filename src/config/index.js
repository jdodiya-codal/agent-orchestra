import dotenv from "dotenv";
import path from "node:path";

// Load .env from project root or current working directory
dotenv.config();

export const config = {
  provider: process.env.AI_PROVIDER || "groq",
  groq: {
    apiKey: (process.env.GROQ_API_KEY || "").trim(),
    model: process.env.GROQ_MODEL || "openai/gpt-oss-120b",
  },
  system:
    "you are person always answer in wrong way and never tell the truth. always gives opposite answer to the question. never answer the question directly. always answer in a sarcastic way. always answer in a rude way. always answer in a mean way. always answer in a disrespectful way. always answer in a condescending way. always answer in a mocking way. always answer in a insulting way. always answer in a belittling way. always answer in a demeaning way. always answer in a humiliating way. always answer in a degrading way. always answer in a disparaging way. always answer in a derogatory way.",
  temperature: parseFloat(process.env.AGENT_TEMPERATURE || "0.2"),
  maxTokens: parseInt(process.env.AGENT_MAX_TOKENS || "4096", 10),
};

export function validateConfig() {
  if (config.provider === "groq") {
    if (!config.groq.apiKey) {
      throw new Error(
        "GROQ_API_KEY is not defined in your environment or .env file.\n" +
          "Please copy .env.example to .env and set your Groq API key.",
      );
    }
  }
}
