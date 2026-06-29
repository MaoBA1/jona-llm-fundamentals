import readline from "readline";
import { CHAPTER_1_TEXT } from "./alice-ch1.js";
import { askOpenAI } from "../openai-service.js";
import { askGemini } from "../gemini-service.js";
import { parseJSONFromString } from "../parsing-service.js";

// Gemini and OpenAI return different response shapes, so we extract rawText based on the apiMode
const extractRawText = (llmResult, apiMode) =>
  apiMode === "openai"
    ? llmResult.choices[0].message.content
    : llmResult.candidates[0].content.parts[0].text;

// Each phrase in the array represents a unique way the character appears in the text.
// We use phrase count as a proxy for presence, then normalize to percentages across all characters.
const calculatePercentages = (characterPhrases) => {
  const totalPhrases = Object.values(characterPhrases).reduce((sum, phrases) => sum + phrases.length, 0);
  return Object.fromEntries(
    Object.entries(characterPhrases).map(([character, phrases]) => [
      character,
      ((phrases.length / totalPhrases) * 100).toFixed(2) + "%",
    ]),
  );
};

// Merges phrase arrays from multiple chunks per character, deduplicating with a Set
const mergeChunkResults = (chunkResults) => {
  const merged = {};
  for (const result of chunkResults) {
    for (const [character, phrases] of Object.entries(result)) {
      if (!merged[character]) merged[character] = new Set();
      phrases.forEach((p) => merged[character].add(p));
    }
  }
  return Object.fromEntries(
    Object.entries(merged).map(([character, set]) => [character, [...set]])
  );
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

  // Split chapter into 50-word chunks — smaller chunks yield more accurate LLM identification
  const words = CHAPTER_1_TEXT.trim().split(/\s+/);
  const chunks = [];
  for (let i = 0; i < words.length; i += 50) {
    chunks.push(words.slice(i, i + 50).join(" "));
  }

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

  const chosenService = apiMode === "openai" ? askOpenAI : askGemini;

  console.log(`\nAnalyzing ${chunks.length} chunks...`);

  // Step 1: send each chunk sequentially, passing identified phrases as context
  // so the model can resolve pronouns that refer to characters introduced in earlier chunks
  const chunkResults = [];
  let context = {};

  for (let i = 0; i < chunks.length; i++) {
    const contextNote = Object.keys(context).length > 0
      ? `\nContext from previous chunks: ${JSON.stringify(context)}`
      : "";
    const userPrompt = `Characters: ${characters.join(", ")}${contextNote}\n\nText:\n${chunks[i]}`;
    const llmResult = await chosenService(model, userPrompt, systemPrompt, responseFormat, temperature);
    const rawText = extractRawText(llmResult, apiMode);
    const result = parseJSONFromString(rawText, "object");
    chunkResults.push(result);
    // Update context with newly found phrases for the next chunk
    for (const [character, phrases] of Object.entries(result)) {
      if (!context[character]) context[character] = new Set();
      phrases.forEach((p) => context[character].add(p));
    }
    console.log(`  chunk ${i + 1}/${chunks.length} done`);
  }

  // Step 2: merge all chunk results and calculate presence percentages
  const mergedPhrases = mergeChunkResults(chunkResults);
  const presencePercentages = calculatePercentages(mergedPhrases);
  console.log("\nResult:");
  console.log(JSON.stringify(presencePercentages, null, 2));
}

analyzeCharacterPresence().catch(console.error);
