import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv"; // to read the .env file

dotenv.config();
const gemini = new GoogleGenAI({}); // initialize the Gemini client and automatically loads the API key from the .env file

export const askGemini = async (
  model,
  userPrompt,
  systemPrompt,
  responseFormat,
  temperature,
) => {
  try {
    const result = await gemini.models.generateContent({
      model,
      contents: [{ role: "user", parts: [{ text: userPrompt }] }],
      config: {
        ...(systemPrompt && { systemInstruction: systemPrompt }),
        thinkingConfig: { thinkingBudget: 0 },
        ...(responseFormat === "json_object" && { responseMimeType: "application/json" }),
        ...(temperature !== undefined && { temperature }),
      },
    });

    return result;
  } catch (error) {
    console.error("Error generating content with LLM:", error.message);
    throw error;
  }
};
