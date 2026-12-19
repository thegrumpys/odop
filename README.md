### ![ODOP logo](https://odop.springdesignsoftware.org/favicon.ico "ODOP logo") Open Design Optimization Platform &nbsp; (ODOP)

ODOP provides features and capabilities to facilitate the analysis and optimal design 
of a broad range of problems that have a mathematical model available.   

[SpringDesignSoftware.org](https://springdesignsoftware.org) provides the best introduction to the spring design app.

Read [About ODOP](https://odop.springdesignsoftware.org/docs/About/index.html), including the Introduction, Requirements, Getting Started and Contact Us pages. 
More detail is available in the [On-line Help](https://odop.springdesignsoftware.org/docs/Help/index.html) facility.   

**Currently available apps include:**

&nbsp; &nbsp; &nbsp; &nbsp; &nbsp; <img height="32" src="./client/public/designtypes/Spring/Compression/favicon.ico"> 
<b>[Compression spring design](https://odop.springdesignsoftware.org?type=Spring%2FCompression)</b> - a full-featured web app enabling the engineering design of compression springs - 
[Details](https://odop.springdesignsoftware.org/docs/Help/DesignTypes/Spring/Compression/description.html)   
<br />

&nbsp; &nbsp; &nbsp; &nbsp; &nbsp; <img height="32" src="./client/public/designtypes/Spring/Extension/favicon.ico"> 
<b>[Extension spring design](https://odop.springdesignsoftware.org?type=Spring%2FExtension)</b> - a full-featured web app enabling the engineering design of extension springs - 
[Details](https://odop.springdesignsoftware.org/docs/Help/DesignTypes/Spring/Extension/description.html)   
<br />

&nbsp; &nbsp; &nbsp; &nbsp; &nbsp; <img height="32" src="./client/public/designtypes/Spring/Torsion/favicon.ico"> 
<b>[Torsion spring design](https://odop.springdesignsoftware.org?type=Spring%2FTorsion)</b> - a full-featured web app enabling the engineering design of torsion springs - 
[Details](https://odop.springdesignsoftware.org/docs/Help/DesignTypes/Spring/Torsion/description.html)   
<br />

&nbsp; &nbsp; &nbsp; &nbsp; &nbsp; <img height="32" src="./client/public/designtypes/Solid/favicon.ico"> 
<b>[Rectangular Solid](https://odop.springdesignsoftware.org?type=Solid)</b> - a familiar to everyone demonstration case - 
[Overview](https://odop.springdesignsoftware.org/docs/Help/DesignTypes/Solid/description.html)   
<br />

&nbsp; &nbsp; &nbsp; &nbsp; &nbsp; <img height="32" src="./client/public/designtypes/Piston-Cylinder/favicon.ico"> 
<b>[Piston-Cylinder design](https://odop.springdesignsoftware.org?type=Piston-Cylinder)</b> - a simple demonstration case - 
[Overview](https://odop.springdesignsoftware.org/docs/Help/DesignTypes/Piston-Cylinder/description.html)   

&nbsp;

**Try:**   
&nbsp; [ODOP on Heroku](https://odop.springdesignsoftware.org/?prompt)  
&nbsp; [Compression spring design in Calculator View](https://odop.springdesignsoftware.org?view=Calculator&execute=welcomeCalc)  
&nbsp; [Rectangular Solid with constraints of USPS "Machinable Parcels"](https://odop.springdesignsoftware.org?type=Solid&name=USPS_MachinableParcels)  

&nbsp;
If you are developing software that utilizes any of this material, please contact us. We would like to work with you.
Specifically, we may be able to integrate pull requests such that your work can more easily take advantage of our future enhancements.

&nbsp;

### Local ODOP MCP server

Use Node 26 and install dependencies with `npm ci` and `npm ci --prefix client` from the repository root.
Configure your MCP client to launch this stdio server, replacing the path with your checkout location.

```json
{
  "mcpServers": {
    "odop": {
      "command": "node",
      "args": ["/absolute/path/to/odop/scripts/mcp.js"]
    }
  }
}
```

Call `odop_init` with `{"type":"Solid"}` to inspect symbol names, input flags, and units.
Output values at this stage can be placeholders. Call `odop_eqnset` to initialize and evaluate in one step.

```json
{"type":"Solid","units":"us","independentVariables":{"Length":3,"Width":2,"Height":4},"calculationInputs":{"Density":2}}
```

Read `dependentVariables.Volume.value` for the result of 24 and `dependentVariables.Weight.value` for 48.
Only numeric symbols with `input: true` can be supplied in their respective groups. Initialization can recalculate material properties. Each request starts from fresh defaults.
Use numeric input values in the selected unit system (`us` by default or `metric`).
Supported types are `Solid`, `Piston-Cylinder`, `Spring/Compression`, `Spring/Extension`, and `Spring/Torsion`.
The server runs locally without a database. The two calculation tools above skip optimization.

#### Interactive design and optimization

Ask the client to open a compression spring with `odop_design`. MCP Apps hosts can display the
design panel with variable selection, edits, Undo, Search, Seek and trade comparisons.
Clients without a panel can call the same tools via chat.

Start a design, hold wire diameter at its current value, constrain the rate, and search for feasibility.

```json
{
  "type": "Spring/Compression",
  "units": "us",
  "operations": [
    {"op":"fix","name":"Wire_Dia"},
    {"op":"constraint","name":"Rate","min":10,"max":20},
    {"op":"search"}
  ]
}
```

Pass the returned `designId` to `odop_design` to continue. A fixed dependent variable is a target
for the solver. Free restores the previous bounds. Omit a bound to preserve it or use null to remove it.

```json
{
  "designId": "<returned ID>",
  "operations": [
    {"op":"free","name":"Wire_Dia"},
    {"op":"set","name":"OD_Free","value":1},
    {"op":"constraint","name":"Rate","max":null},
    {"op":"seek","name":"Weight","direction":"min"}
  ]
}
```

Use `odop_trade` to compare explicit alternatives. Each trial starts from the same design
and runs Search. Inspect feasibility, objective, termination and variable values before
continuing with the preferred trial's ID. This comparison is independent of the React Trade dialog.

```json
{
  "designId":"<returned ID>",
  "alternatives":[
    [{"op":"constraint","name":"Rate","min":12},{"op":"constraint","name":"Weight","max":0.2}],
    [{"op":"constraint","name":"Rate","min":15},{"op":"constraint","name":"Weight","max":0.25}]
  ]
}
```

The server keeps the latest 100 snapshots in memory per MCP session. Restarting clears them.
Each design call creates a new snapshot. The panel supports up to eight trials with twelve bounds each.
Run `./node_modules/.bin/mocha test/mcp_test.js` to test the tools and panel without a database.

#### Streamable HTTP for Microsoft Copilot

The stdio command remains `node scripts/mcp.js` (or `npm run --silent mcp:stdio`).
Run the same tools and panel in a separate Express process with Node 26 and both sets
of dependencies installed, including the client development dependencies.

```sh
export MCP_API_KEY="$(openssl rand -hex 32)"
PORT=5001 npm run mcp:http
```

The local endpoint is `http://127.0.0.1:5001/mcp`. Configure a Streamable HTTP client
with the same key in `X-API-Key` or `Authorization: Bearer <key>` on every request.
Keep the key out of source control, chat, URLs and manifests. Local mode accepts
only loopback hostnames. No database is required.

For a hosted deployment, use a **separate Heroku app** with one web dyno.
Set these config vars on that app only.

| Variable | Value |
| --- | --- |
| `ODOP_SERVICE` | `mcp` selects the HTTP MCP process in the Procfile. The default runs the website. |
| `MCP_PUBLIC_URL` | Public HTTPS origin, e.g. `https://odop-mcp.example.org` |
| `MCP_API_KEY` | A private random key generated for this deployment, at least 32 bytes |

Setting the public URL enables binding on all interfaces. Only expose the process behind
a trusted proxy that terminates TLS, preserves Host and sets X-Forwarded-Proto.
Block direct access to the backend port. Requests with an Origin must match the public origin.
The API key is shared service authentication. It does not identify individual Microsoft users.

In [Copilot Studio](https://learn.microsoft.com/en-us/microsoft-copilot-studio/agents-experience/tools-add-mcp-server),
add a new MCP server tool using the public URL plus `/mcp`, choose API key authentication,
and use the header `X-API-Key`. Save the key in the connection. For a Microsoft 365
declarative agent use the [remote MCP plugin configuration](https://learn.microsoft.com/en-us/plugins/configure-plugin-mcp-servers).
Check tool discovery and ask the agent to evaluate a 2 by 3 by 4 Solid with `odop_eqnset`.
Expect volume 24. Try `odop_design` for the interactive panel in MCP Apps hosts.

Clients must retain the Mcp-Session-Id from initialization. HTTP sessions are limited to 32
per process and expire after 30 minutes of inactivity, checked once a minute.
DELETE closes a session. Reconnect after a 404. Restarts discard all snapshots.
The solver runs synchronously, so long searches can delay other requests.

Run `./node_modules/.bin/mocha test/mcp_test.js test/mcp_http_test.js` for both transports.
