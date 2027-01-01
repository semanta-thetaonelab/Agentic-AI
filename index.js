// In this lecture, we learn LLM can't remember the previous conversation
// we need to store the conversation and send it with new converstion
import Anthropic from "@anthropic-ai/sdk"
import readline from "node:readline/promises"

const messages = []
const client = new Anthropic()

const assistantMessageStore = (message) => {

  messages.push({
    role: "assistant",
    content: message
  })
}
const userMessageStore = (message) => {
  messages.push({
    role: "user",
    content: message
  })
}
function getCurrentTime() {
  return new Date().toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}
const tools = [
  {
    name: "get_current_time",
    description: "Get the current local time.",
    input_schema: {
      type: "object",
      properties: {},
      required: [],
    },
  },
];
// Which function implements each tool. The model only ever gives us back a
// tool *name*, so this is how we turn that name into something runnable.
const toolFunctions = {
  get_current_time: getCurrentTime,
}

const chat = async () => {
  let response = await client.messages.create({
    model: process.env.ANTHROPIC_MODEL,
    max_tokens: 1000,
    messages: messages,
    tools: tools,
  })
  console.log(response,"RESPONSE")
  // The model may ask to use tools before it can answer, so keep going while it
  // does. Each round: run the tools it asked for, hand the results back, and
  // let it decide whether it needs anything else.
  while (response.stop_reason === "tool_use") {
    // Store the assistant turn *as it came back*. The tool_use block has to
    // stay in the history so the tool_result below has an id to reference.
    messages.push({ role: "assistant", content: response.content })

    const toolResults = response.content
      .filter((block) => block.type === "tool_use")
      .map((block) => {
        const run = toolFunctions[block.name]
        const result = run ? run(block.input) : `Unknown tool: ${block.name}`
        return {
          type: "tool_result",
          tool_use_id: block.id,
          content: String(result),
        }
      })

    // Every result from one assistant turn goes back in a single user message.
    messages.push({ role: "user", content: toolResults })

    response = await client.messages.create({
      model: process.env.ANTHROPIC_MODEL,
      max_tokens: 1000,
      messages: messages,
      tools: tools,
    })
    // console.log(response)
  }

  const text = response.content.find((block) => block.type === "text")?.text || ""
  assistantMessageStore(text)
  return text
}

const start = async () => {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  })

  console.log("Chat started. Type your message, or 'exit' to quit.\n")

  while (true) {
    let input
    try {
      input = await rl.question("You: ")
    } catch {
      break // Ctrl+C / Ctrl+D closed the terminal
    }

    const prompt = input.trim()
    if (!prompt) continue
    if (prompt === "exit" || prompt === "quit") break

    userMessageStore(prompt)

    try {
      const answer = await chat()
      console.log(`\nAssistant: ${answer}\n`)
    } catch (error) {
      // Drop the unanswered message so the history stays valid for the next turn
      messages.pop()
      console.error(`\nError: ${error.message}\n`)
    }
    console.log(JSON.stringify(messages))
  }

  rl.close()
  console.log("Bye.")
}

start()
