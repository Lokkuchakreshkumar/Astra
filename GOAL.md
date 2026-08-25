Our goal is **not** to build another ChatGPT, another browser-use clone, or another enterprise chatbot.

Our goal is:

# Build a Secure Agent Harness

A system that lets an AI agent **see, think, and act on a user's computer and enterprise data**, while the harness controls:

**what the agent can see, which model sees it, what tools it can use, what actions it can perform, and what data is allowed to leave the machine.**

In one sentence:

> **We are building a security-controlled execution layer for AI agents that can operate across browsers, files, code, documents, email, and enterprise knowledge, with Cloud and Local models interchangeable underneath.**

### The core loop

```text
User gives task
      ↓
Agent understands/plans
      ↓
Model Router
      ↓
Context Firewall
      ↓
Policy Check
      ↓
Agent uses tools
      ↓
Browser / Files / Code / Email / RAG / OCR
      ↓
Observe result
      ↓
Continue
      ↓
Produce real output
      ↓
Audit everything
```

### Where the two PSs fit

**SIH26171 gives us the perception/privacy problem:**

```text
Browser
  ↓
Screenshot
  ↓
Local visual perception
  ↓
Detect PII/secrets
  ↓
Redact
  ↓
Safe context → Agent
```

**PS26117 gives us the enterprise-agent problem:**

```text
Confidential documents
  ↓
Local OCR/Vision
  ↓
Private knowledge base
  ↓
Agent
  ↓
Tools
  ↓
Real deliverable
```

### Our actual differentiator

The **harness in the middle**:

```text
                AI AGENT
                   │
          ┌────────▼────────┐
          │ SECURE HARNESS  │
          │                 │
          │ Context control │
          │ Model routing   │
          │ Tool control    │
          │ Policy          │
          │ Sandboxing      │
          │ Audit           │
          └────────┬────────┘
                   │
       ┌───────────┼────────────┐
       ▼           ▼            ▼
    Browser      Files        Code
       │           │            │
     Email        RAG        Documents
```

And underneath:

```text
             MODEL GATEWAY
                  │
          ┌───────┴───────┐
          ▼               ▼
       CLOUD             LOCAL
     OpenRouter       Open-weight
```

So **the same agent and same tools work in both modes**.

Cloud mode gives you good demo performance today.

Local mode is the sovereign deployment target.

### The final demo we should be able to show

One task like:

> **"Find the inspection report on the vendor portal, analyze it against our internal SOP, and prepare an approval note."**

Your system:

```text
Browser
 ↓
Local perception
 ↓
PII redaction
 ↓
Browser agent
 ↓
Download report
 ↓
OCR / Vision
 ↓
Internal RAG
 ↓
Reasoning model
 ↓
Generate approval_note.docx
 ↓
Audit trail
```

Then switch:

```text
☁ Cloud Model
        ↕
🏠 Local Model
```

without changing the application.

So, stripped down to the essence:

> **We're building the runtime that makes AI agents useful and controllable in environments where giving an AI unrestricted access to the browser, files, code, and confidential enterprise data is dangerous.**

That's the goal.
