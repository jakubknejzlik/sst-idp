import { defineIdp } from "sst-idp";

/** The least an instance has to say: a name, who may sign up, the sender and one resource. */
export default defineIdp({
  brand: { name: "Example ID" },
  access: { mode: "public" },
  email: { from: "Example ID <no-reply@id.example.com>" },
  resources: [{
    id: "https://api.example.com/mcp",
    scopes: [
      { id: "notes:read", description: "Read your notes" },
      { id: "notes:write", description: "Change your notes" },
    ],
  }],
});
