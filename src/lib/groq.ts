import Groq from "groq-sdk";

const rawKey = (import.meta.env as any).VITE_GROQ_API_KEY || (typeof process !== 'undefined' ? process.env.GROQ_API_KEY : undefined) || "";
const apiKey = rawKey.trim();

let groqInstance: Groq | null = null;

export function isGroqConfigured() {
  return apiKey && apiKey !== "" && !apiKey.includes('placeholder');
}

function getGroq() {
  if (!groqInstance) {
    if (!isGroqConfigured()) {
      console.error("GROQ_API_KEY is missing or invalid.");
      throw new Error("GROQ_API_KEY is not configured. Please add it to your environment variables in the Secrets panel as VITE_GROQ_API_KEY.");
    }
    groqInstance = new Groq({ apiKey, dangerouslyAllowBrowser: true });
  }
  return groqInstance;
}

const MODEL = "llama-3.1-8b-instant"; // Much higher rate limits than 70b version

export async function groqGenerate(prompt: string, systemPrompt?: string, model: string = MODEL): Promise<any> {
  const groq = getGroq();
  
  const executeGeneration = async (useJsonMode: boolean) => {
    const messages: any[] = [];
    const effectiveSystemPrompt = `${systemPrompt || "You are a helpful assistant."}\nReturn ONLY valid JSON. No markdown formatting. No conversational filler.`;
    
    messages.push({ role: "system", content: effectiveSystemPrompt });
    messages.push({ role: "user", content: prompt });

    const config: any = {
      model: model,
      messages,
      temperature: 0.1,
    };

    if (useJsonMode) {
      config.response_format = { type: "json_object" };
    }

    return await groq.chat.completions.create(config);
  };

  try {
    let completion;
    try {
      // Try with JSON mode first
      completion = await executeGeneration(true);
    } catch (jsonModeError: any) {
      console.warn("Groq JSON mode failed, retrying without strict mode...", jsonModeError);
      // Fallback to non-JSON mode if strict validation fails
      completion = await executeGeneration(false);
    }

    let content = completion.choices[0]?.message?.content || "";
    
    // Cleaning
    if (content.includes("```json")) {
      content = content.split("```json")[1].split("```")[0].trim();
    } else if (content.includes("```")) {
      content = content.split("```")[1].split("```")[0].trim();
    }

    try {
      const startIdx = content.indexOf('{');
      const endIdx = content.lastIndexOf('}');
      
      if (startIdx !== -1 && endIdx !== -1 && endIdx >= startIdx) {
        const potentialJson = content.substring(startIdx, endIdx + 1);
        return JSON.parse(potentialJson);
      }
      
      return JSON.parse(content);
    } catch (parseError) {
      console.error("Groq JSON parsing failed. Content sample:", content.substring(0, 200));
      throw parseError;
    }
  } catch (error: any) {
    console.error("Groq generation failed:", error);
    throw error;
  }
}
