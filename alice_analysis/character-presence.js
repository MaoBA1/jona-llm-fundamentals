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

// Sums scores per character across all chunks
const mergeChunkResults = (chunkResults) => {
  const merged = {};
  for (const result of chunkResults) {
    for (const [character, score] of Object.entries(result)) {
      merged[character] = (merged[character] || 0) + score;
    }
  }
  return merged;
};

const calculatePercentages = (characterCounts) => {
  const total = Object.values(characterCounts).reduce((sum, count) => sum + count, 0);
  return Object.fromEntries(
    Object.entries(characterCounts).map(([character, count]) => [
      character,
      ((count / total) * 100).toFixed(2) + "%",
    ]),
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

  // Split chapter into at most 6 chunks to stay within Gemini free tier limits (5 req/min, 20 req/day)
  const words = CHAPTER_1_TEXT.trim().split(/\s+/);
  const chunkSize = Math.ceil(words.length / 6);
  const chunks = [];
  for (let i = 0; i < words.length; i += chunkSize) {
    chunks.push(words.slice(i, i + chunkSize).join(" "));
  }

  // Each chunk gets a score per character rather than a phrase list —
  // the model judges how present each character is in the passage as a whole
  const systemPrompt = `
    You are a literary analysis assistant. For each text chunk you receive, assign a presence score to each character in the provided list.
    Score each character from 0 to 3:
      0 = not present in this chunk
      1 = briefly mentioned or referenced
      2 = present but not the main focus
      3 = the primary or dominant presence in this chunk
    Return ONLY a JSON object with character names as keys and their scores as integer values. No explanations, no markdown, just raw JSON.
    Example output: {"alice": 3, "rabbit": 1, "cat": 0, "sister": 0}
  `;

  const chosenService = apiMode === "openai" ? askOpenAI : askGemini;

  console.log(`\nAnalyzing ${chunks.length} chunks...`);

  // Step 1: score each chunk independently
  const chunkResults = [];

  for (let i = 0; i < chunks.length; i++) {
    const userPrompt = `Characters: ${characters.join(", ")}\n\nText:\n${chunks[i]}`;
    const llmResult = await chosenService(model, userPrompt, systemPrompt, responseFormat, temperature);
    const rawText = extractRawText(llmResult, apiMode);
    chunkResults.push(parseJSONFromString(rawText, "object"));
    console.log(`  chunk ${i + 1}/${chunks.length} done`);
    // Wait 5s between requests — LLM response takes ~2-3s, keeping total gap safely under 5 req/min
    if (i < chunks.length - 1) await new Promise((resolve) => setTimeout(resolve, 5000));
  }

  // Step 2: sum scores across all chunks and calculate presence percentages
  const totalScores = mergeChunkResults(chunkResults);
  const presencePercentages = calculatePercentages(totalScores);
  console.log("\nResult:");
  console.log(JSON.stringify(presencePercentages, null, 2));
}

analyzeCharacterPresence().catch(console.error);
