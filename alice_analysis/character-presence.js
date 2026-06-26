import readline from "readline";
import { CHAPTER_1_TEXT } from "./alice-ch1.js";
import { askOpenAI } from "../openai-service.js";
import { askGemini } from "../gemini-service.js";
import { parseJSONFromString } from "../parsing-service.js";

// Gemini and OpenAI return different response shapes, so we extract rawText based on the apiMode
const parseAnswer = (llmResult, apiMode) => {
  const rawText = apiMode === "openai" ? llmResult.choices[0].message.content : llmResult.candidates[0].content.parts[0].text;
  const characterPhrases = parseJSONFromString(rawText, "object");

  // Each phrase in the array represents a unique way the character appears in the text.
  // We use phrase count as a proxy for presence, then normalize to percentages across all characters.
  const totalPhrases = Object.values(characterPhrases).reduce((sum, phrases) => sum + phrases.length, 0);
  const presencePercentages = Object.fromEntries(
    Object.entries(characterPhrases).map(([character, phrases]) => [
      character,
      ((phrases.length / totalPhrases) * 100).toFixed(2) + "%",
    ]),
  );
  console.log(JSON.stringify(presencePercentages, null, 2));
};

// Wraps readline in a promise so we can use await for user input
const askUser = (question) =>
  new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });

async function analyzeCharacterPresence() {
  console.log("Select a model to use:");
  console.log("  1. llama3.2 (Ollama, local)");
  console.log("  2. gemini-2.5-flash (Gemini, cloud)");

  const choice = await askUser("Enter 1 or 2: ");

  if (choice !== "1" && choice !== "2") {
    console.error("Invalid choice. Please enter 1 or 2.");
    process.exit(1);
  }

  const apiMode = choice === "1" ? "openai" : "gemini";
  const model = choice === "1" ? "llama3.2" : "gemini-2.5-flash";

  const temperature = 0; // Minimize randomness for consistent results across runs
  const responseFormat = "json_object";
  const characters = ["alice", "rabbit", "cat", "sister"];
  const chapterText = CHAPTER_1_TEXT;

  // Step 1: ask the LLM to identify all phrases that refer to each character
  const userPrompt = `
    Characters: ${characters.join(", ")};
    Text:
    ${chapterText}
  `;

  const systemPrompt = `
    You are a literary analysis assistant. Your job is to identify every word, phrase, or expression in a text that refers to a given character — including their name, pronouns, nicknames, and contextual references (e.g. "the girl", "she", "her").
    Return ONLY a JSON object where each key is a character name from the provided list, and the value is an array of unique strings that refer to that character in the text. No explanations, no markdown, just raw JSON.
    Example output:
    {
      "alice": ["Alice", "she", "her", "the girl", "the poor little thing"],
      "rabbit": ["the Rabbit", "the White Rabbit", "he", "him"]
    }
    Only include characters from the list provided by the user. If a character does not appear in the text, return an empty array for them.
  `;

  // Step 2: parse the LLM response and calculate presence percentages
  const chosenService = apiMode === "openai" ? askOpenAI : askGemini;
  chosenService(model, userPrompt, systemPrompt, responseFormat, temperature)
    .then((llmResult) => parseAnswer(llmResult, apiMode))
    .catch((error) => {
      console.error("Error analyzing character presence:", error);
    });
}

analyzeCharacterPresence().catch(console.error);
