import { CHAPTER_1_TEXT } from "./alice-ch1.js";
import { askGemini } from "../gemini-service.js";
import { askOpenAI } from "../openai-service.js";

async function analyzeCharacterPresence() {
  // const model = "gemini-3.5-flash";
  const characters = ["alice", "rabbit", "cat", "sister"]; // for simplicity, instead of dynamically extracting characters
  const chapterText = CHAPTER_1_TEXT;
  console.log("test");
  
  askOpenAI("llama3.2", `Analyze the following text and identify the presence of the characters: ${characters.join(", ")}. Provide a JSON response indicating which characters are present and their frequency in the text. Text: ${chapterText}`, "You are a literary analysis assistant.").then((response) => {
    console.log("LLM Response:", response.choices[0].message.content);
  }).catch((error) => {
    console.error("Error analyzing character presence:", error);
  });
  
  // TODO: implement character presence analysis
  //  Note: you have a `parsing-service.js` file - you can use it to parse the JSON response from the LLM,
  //  but you'll have a task later to implement your own parser, so I recommend not looking at the file yet, just use it and trust me
}

analyzeCharacterPresence().catch(console.error);
