import { OpenAI } from "openai";

const OLLAMA_BASE_URL = "http://localhost:11434/v1";
const OLLAMA_API_KEY = "ollama";

const baseURL = process.env.OLLAMA_BASE_URL || OLLAMA_BASE_URL;
const apiKey = process.env.OLLAMA_API_KEY || OLLAMA_API_KEY;

const openai = new OpenAI({ baseURL, apiKey });
export const askOpenAI = async (
  model = "llama3.2",
  userPrompt,
  systemPrompt,
  responseFormat,
  temperature,
) => {
  try {
    const result = await openai.chat.completions.create({
      model: model,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      ...(responseFormat && { response_format: { type: responseFormat } }),
      ...(temperature !== undefined && { temperature }),
    });

    return result;
  } catch (error) {
    console.error("Error generating content with LLM:", error);
    throw error;
  }
};
