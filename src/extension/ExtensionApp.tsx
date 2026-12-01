import { ActionIcon, MantineProvider, Tabs, Title, Tooltip } from "@mantine/core";
import { QueryClientProvider } from "@tanstack/react-query";
import * as SDK from "azure-devops-extension-sdk";
import * as React from "react";
import { createAuthFetch } from "../shared/api/authFetch";
import { queryClient } from "../shared/api/queryClient";
import { CurrentTeamTab } from "../shared/components/CurrentTeamTab";
import { MultiTeamTab } from "../shared/components/MultiTeamTab";
import { SettingsTab } from "../shared/components/SettingsTab";
import { SprintStatsTab } from "../shared/components/SprintStatsTab";
import { TrendsTab } from "../shared/components/TrendsTab";
import { PlatformProvider } from "../shared/context/PlatformContext";
import { SettingsProvider } from "../shared/context/SettingsContext";
import { isDevHarness } from "../shared/devHarness";
import { theme } from "../shared/styles/theme";
import { ExtensionPlatformService } from "./ExtensionPlatformService";

// Import Mantine Styles for the extension package
import "../shared/styles/mantine.css";

const platformService = new ExtensionPlatformService();

// authFetch fetches a fresh token per call, so a single instance is safe to
// reuse across queries and refreshes.
const authFetch = createAuthFetch(() => SDK.getAccessToken());

export interface ExtensionContext {
  origin: string;
  collection: string;
  project: string;
  team: string;
  sprint: string;
  iterationPath: string;
}

export function resolveOrigin(collection: string): string {
  let origin = "https://dev.azure.com";
  if (document.referrer) {
    try {
      const refUrl = new URL(document.referrer);
      const collectionLower = collection.toLowerCase();
      const pathSegments = refUrl.pathname.split("/").filter(Boolean);
      const collectionIndex = pathSegments.findIndex(seg => decodeURIComponent(seg).toLowerCase() === collectionLower);

      if (collectionIndex !== -1) {
        const prefixSegments = pathSegments.slice(0, collectionIndex);
        const pathPrefix = prefixSegments.length > 0 ? `/${prefixSegments.join("/")}` : "";
        origin = `${refUrl.origin}${pathPrefix}`;
      } else {
        origin = refUrl.origin;
      }
    } catch (e) {
      console.warn("Failed to resolve origin from document.referrer:", e);
    }
  }
  return origin;
}

function buildExtensionContext(): ExtensionContext {
  const hostContext = SDK.getHost();
  const collection = hostContext.name || "DefaultCollection";
  const webContext = SDK.getWebContext();
  const project = webContext?.project?.name || "";
  const team = webContext?.team?.name || "";
  const origin = resolveOrigin(collection);

  const config = SDK.getConfiguration();
  let sprint = "Sprint 1";
  let iterationPath = "Sprint 1";

  const iterationObj = config["iteration"];
  if (iterationObj) {
    sprint = iterationObj["name"] || "";
    const rawPath = iterationObj["path"] || "";
    const prefix = `${project}\\`;
    if (rawPath.toLowerCase().startsWith(prefix.toLowerCase())) {
      iterationPath = rawPath.substring(prefix.length).replace(/\\/g, "/");
    } else {
      iterationPath = rawPath.replace(/\\/g, "/");
    }
  }

  return { origin, collection, project, team, sprint, iterationPath };
}

export const isColorDark = (color: string): boolean => {
  if (!color) return false;
  const cleanColor = color.trim().toLowerCase();

  if (cleanColor.startsWith("#")) {
    const hex = cleanColor.slice(1);
    let r = 0,
      g = 0,
      b = 0;
    if (hex.length === 3) {
      const rChar = hex[0];
      const gChar = hex[1];
      const bChar = hex[2];
      if (rChar && gChar && bChar) {
        r = parseInt(rChar + rChar, 16);
        g = parseInt(gChar + gChar, 16);
        b = parseInt(bChar + bChar, 16);
      }
    } else if (hex.length === 6) {
      r = parseInt(hex.slice(0, 2), 16);
      g = parseInt(hex.slice(2, 4), 16);
      b = parseInt(hex.slice(4, 6), 16);
    } else {
      return false;
    }
    const brightness = 0.299 * r + 0.587 * g + 0.114 * b;
    return brightness < 128;
  }

  if (cleanColor.startsWith("rgb")) {
    const matches = cleanColor.match(/\d+/g);
    if (matches && matches.length >= 3) {
      const rStr = matches[0];
      const gStr = matches[1];
      const bStr = matches[2];
      if (rStr && gStr && bStr) {
        const r = parseInt(rStr, 10);
        const g = parseInt(gStr, 10);
        const b = parseInt(bStr, 10);
        const brightness = 0.299 * r + 0.587 * g + 0.114 * b;
        return brightness < 128;
      }
    }
  }

  const darkNames = ["black", "dark", "navy", "purple", "indigo", "maroon", "blue", "grey", "gray"];
  if (darkNames.some(name => cleanColor.includes(name))) {
    return true;
  }

  return false;
};

const detectTheme = (): "light" | "dark" => {
  const rootStyle = getComputedStyle(document.documentElement);
  const bodyStyle = getComputedStyle(document.body);

  const bgColor = rootStyle.getPropertyValue("--background-color").trim() || bodyStyle.getPropertyValue("--background-color").trim();

  const textColor = rootStyle.getPropertyValue("--text-primary-color").trim() || bodyStyle.getPropertyValue("--text-primary-color").trim();

  if (bgColor) {
    return isColorDark(bgColor) ? "dark" : "light";
  }

  if (textColor) {
    return isColorDark(textColor) ? "light" : "dark";
  }

  return "light";
};

export const ExtensionApp = () => {
  const [loading, setLoading] = React.useState(true);
  const [context, setContext] = React.useState<ExtensionContext | null>(null);
  const [colorScheme, setColorScheme] = React.useState<"light" | "dark">("light");
  const hasNotified = React.useRef(false);

  React.useEffect(() => {
    async function init() {
      const ctx = buildExtensionContext();
      setContext(ctx);
      setColorScheme(detectTheme());
      setLoading(false);

      if (!hasNotified.current) {
        SDK.notifyLoadSucceeded();
        hasNotified.current = true;
      }
    }

    init().catch(err => {
      console.error("Failed to initialize extension context:", err);
      SDK.notifyLoadFailed(err instanceof Error ? err : new Error(String(err)));
      setLoading(false);
    });

    const handleThemeApplied = () => {
      setColorScheme(detectTheme());
    };

    const handleMessage = (event: MessageEvent) => {
      if (event.source !== window.parent) return;
      if (event.data && typeof event.data === "object") {
        if (event.data.method === "onIterationChanged" || event.data.method === "iterationChanged" || event.data.method === "configurationUpdated") {
          const ctx = buildExtensionContext();
          setContext(ctx);
        }
      }
    };

    window.addEventListener("themeApplied", handleThemeApplied);
    window.addEventListener("message", handleMessage);
    return () => {
      window.removeEventListener("themeApplied", handleThemeApplied);
      window.removeEventListener("message", handleMessage);
    };
  }, []);

  if (loading) {
    return <div style={{ padding: "20px", fontFamily: "sans-serif" }}>Loading Sprint Report Generator context...</div>;
  }

  if (!context) {
    return <div style={{ padding: "20px", color: "red", fontFamily: "sans-serif" }}>Error: Could not load ADOS context.</div>;
  }

  return (
    <QueryClientProvider client={queryClient}>
      <PlatformProvider value={platformService}>
        <MantineProvider theme={theme} forceColorScheme={colorScheme}>
          <div style={{ padding: "16px", height: "100vh", display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "1rem" }}>
              <Title order={3} fw={400} style={{ flexGrow: 1 }}>
                <span>{context.sprint} Reports</span>
              </Title>
              {isDevHarness && (
                <Tooltip label="Refresh data for current sprint">
                  <ActionIcon variant="subtle" onClick={() => queryClient.invalidateQueries()} aria-label="Refresh">
                    &#x21bb;
                  </ActionIcon>
                </Tooltip>
              )}
            </div>

            <SettingsProvider key={`${context.collection}-${context.project}`} collection={context.collection} project={context.project}>
              <Tabs defaultValue="current-team" style={{ flexGrow: 1, display: "flex", flexDirection: "column", minHeight: 0 }}>
                <Tabs.List>
                  <Tabs.Tab value="current-team">Current Team</Tabs.Tab>
                  <Tabs.Tab value="multi-team">Multi-Team</Tabs.Tab>
                  <Tabs.Tab value="sprint-stats">Sprint Stats</Tabs.Tab>
                  <Tabs.Tab value="trends">Trends</Tabs.Tab>
                  <Tabs.Tab value="settings" ml="auto">
                    Settings
                  </Tabs.Tab>
                </Tabs.List>

                <Tabs.Panel value="current-team" pt="md" style={{ flexGrow: 1, minHeight: 0, overflow: "hidden" }}>
                  <CurrentTeamTab origin={context.origin} collection={context.collection} project={context.project} team={context.team} sprint={context.sprint} iterationPath={context.iterationPath} fetchFn={authFetch} />
                </Tabs.Panel>

                <Tabs.Panel value="multi-team" pt="md" style={{ flexGrow: 1, minHeight: 0, overflow: "hidden" }}>
                  <MultiTeamTab origin={context.origin} collection={context.collection} project={context.project} currentTeam={context.team} sprint={context.sprint} iterationPath={context.iterationPath} fetchFn={authFetch} />
                </Tabs.Panel>

                <Tabs.Panel value="sprint-stats" pt="md" style={{ flexGrow: 1, minHeight: 0, overflow: "hidden" }}>
                  <SprintStatsTab origin={context.origin} collection={context.collection} project={context.project} team={context.team} sprint={context.sprint} iterationPath={context.iterationPath} fetchFn={authFetch} />
                </Tabs.Panel>

                <Tabs.Panel value="trends" pt="md" style={{ flexGrow: 1, minHeight: 0, overflow: "hidden" }}>
                  <TrendsTab origin={context.origin} collection={context.collection} project={context.project} team={context.team} sprint={context.sprint} iterationPath={context.iterationPath} fetchFn={authFetch} />
                </Tabs.Panel>

                <Tabs.Panel value="settings" pt="md" style={{ flexGrow: 1, minHeight: 0, overflow: "hidden" }}>
                  <SettingsTab origin={context.origin} collection={context.collection} project={context.project} fetchFn={authFetch} />
                </Tabs.Panel>
              </Tabs>
            </SettingsProvider>
          </div>
        </MantineProvider>
      </PlatformProvider>
    </QueryClientProvider>
  );
};
