import { askGemini } from "./gemini-service.js";


const isPositiveReview = (llmResult) => {
  return llmResult.toLowerCase().includes("positive"); // naive implementation - we'll improve next lesson
};

const run = async () => {
  try {
    const model = "gemini-2.5-flash";
  const userPrompt = `
  Is the following a positive or negative review?
  "Yeah, this was the *best* book ever - as if."`;

  const response = await askGemini(model, userPrompt);
  const { text: responseText, usageMetadata } = response;

  console.log("=".repeat(10) + " responseText " + "=".repeat(10));  
  console.log(responseText);
  console.log("=".repeat(20));
  
  console.log("\n---\n");
  console.log(`Input tokens: ${usageMetadata.promptTokenCount}`);
  console.log(`Output tokens: ${usageMetadata.candidatesTokenCount}`);
  console.log("\n---\n");

  if (isPositiveReview(responseText)) {
    console.log("Celebrate.");
  } else {
    console.log("Alert the author!");
  }
  } catch (error) {
    console.error("Error running the LLM:", error.message);
  }
};

run();
