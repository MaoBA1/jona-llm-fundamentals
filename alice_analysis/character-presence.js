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

const calculatePercentages = (characterCounts) => {
  const total = Object.values(characterCounts).reduce((sum, count) => sum + count, 0);
  return Object.fromEntries(
    Object.entries(characterCounts).map(([character, count]) => [
      character,
      ((count / total) * 100).toFixed(2) + "%",
    ]),
  );
};


// Sums phrase counts per character across all chunks — same phrase type appearing in multiple chunks
// counts multiple times, reflecting how frequently a character is referenced throughout the text
const mergeChunkResults = (chunkResults) => {
  const merged = {};
  for (const result of chunkResults) {
    for (const [character, phrases] of Object.entries(result)) {
      if (!merged[character]) merged[character] = 0;
      merged[character] += phrases.length;
    }
  }
  return merged;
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

  // Split chapter into at most 6 chunks to stay within Gemini free tier limits (5 req/min, 20 req/day)
  const words = CHAPTER_1_TEXT.trim().split(/\s+/);
  const chunkSize = Math.ceil(words.length / 6);
  const chunks = [];
  for (let i = 0; i < words.length; i += chunkSize) {
    chunks.push(words.slice(i, i + chunkSize).join(" "));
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

  // Step 1: send each chunk independently — no context passed between chunks
  // to avoid forcing pronoun assignments from earlier chunks onto later ones
  const chunkResults = [];

  for (let i = 0; i < chunks.length; i++) {
    const userPrompt = `Characters: ${characters.join(", ")}\n\nText:\n${chunks[i]}`;
    const llmResult = await chosenService(model, userPrompt, systemPrompt, responseFormat, temperature);
    const rawText = extractRawText(llmResult, apiMode);
    chunkResults.push(parseJSONFromString(rawText, "object"));
    console.log(chunkResults);
    
    console.log(`  chunk ${i + 1}/${chunks.length} done`);
    // Wait 5s between requests — LLM response takes ~2-3s, keeping total gap safely under 5 req/min
    if (i < chunks.length - 1 || apiMode === "gemini") await new Promise((resolve) => setTimeout(resolve, 5000));
  }

  // Step 2: merge all chunk results and calculate presence percentages
  const mergedPhrases = mergeChunkResults(chunkResults);
  const presencePercentages = calculatePercentages(mergedPhrases);
  console.log("\nResult:");
  console.log(JSON.stringify(presencePercentages, null, 2));
}

analyzeCharacterPresence().catch(console.error);
