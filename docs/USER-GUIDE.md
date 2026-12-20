# POWERGRID ER-I operator guide

Start with **Overview**. The charts show a saved snapshot and remain available while signed out. A live prediction runs a model on available data. Check the dates before treating a result as current.

```mermaid
flowchart TD
    start["Open Overview"] --> filter["Select dates, voltage and states"]
    filter --> view["Inspect an asset, grid event or corridor"]
    view --> need{"Need a live result?"}
    need -->|No| review["Review the snapshot and record findings"]
    need -->|Yes| login["Sign in and check model status"]
    login --> ready{"Action available?"}
    ready -->|Yes| run["Run the action and compare with the snapshot"]
    ready -->|No| review
    run --> review
```

## Choose a screen

| Screen | What to check |
|---|---|
| Overview | Scan regional indicators and identify which area needs attention. |
| Asset Health | Select an asset. Compare its sensor history with estimated remaining useful life in days and any unusual readings. |
| Grid Operations | Review demand and outages. Use **Refresh 7-day forecast** for demand or **Classify outage scenario** to assess a possible cause. |
| Corridor Monitor | Locate a segment on the map. Review vegetation risk and changes in the vegetation index (NDVI). |

Use the date range, **Voltage** and state filters to narrow the view. If results disappear, choose **Reset filters** and add one filter at a time. The grid scenario clock uses Indian Standard Time (IST, UTC+05:30). Check chart dates separately.

Choose **Light** or **Dark** in the top bar to switch to that theme. On smaller screens, use the sun or moon button.

## Run a live check

Choose **Sign in** in the top bar and enter your operator username and password. Open the relevant panel and select the action. If your session expires, sign in again. Use **Sign out** when leaving a shared workstation.

On large screens, the model status pill shows what the server can run.

- **Full · 9/9** means all nine model capabilities are loaded. The count shows how many are ready.
- **Core · 512MB mode** is typical on the free server. Seven capabilities remain available. Dynamic Line Loading (DLL) and the corridor NDVI forecast are paused to fit available memory. You can still assess current vegetation risk. The memory figure varies and may be absent.
- **Offline · Snapshots** means the dashboard could not check the server. Continue reviewing saved charts and retry after the service starts.

## Document Q&A

Under **Document Q&A**, enter a specific question and select **Search indexed documents**. Check the cited document and page before relying on the answer. If you see **Document corpus not yet loaded**, ask the administrator to index the approved PDFs and enable the collection. Signing in alone cannot make those documents available.
