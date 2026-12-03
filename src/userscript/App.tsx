import { createTheme, MantineProvider, Portal } from "@mantine/core";
import { useColorScheme } from "@mantine/hooks";
import { QueryClientProvider } from "@tanstack/react-query";
import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from "react";
import { queryClient } from "../shared/api/queryClient";
import { PlatformProvider } from "../shared/context/PlatformContext";
import { theme } from "../shared/styles/theme";
import { BrowserPlatformService } from "./BrowserPlatformService";
import { ReportDialog } from "./ReportDialog";

const platformService = new BrowserPlatformService();

const isNavDark = () => {
  const navMenu = document.querySelector(".project-navigation");
  return navMenu !== null && getComputedStyle(navMenu).backgroundColor === "rgb(59, 58, 57)";
};

interface AppProps {
  /** Shadow host element; Mantine applies the colour scheme attribute and CSS variables here. */
  host: HTMLElement;
  /** Element inside the shadow root that Mantine portals (menus, tooltips, dialog) render into. */
  portalTarget: HTMLElement;
}

export const App = ({ host, portalTarget }: AppProps) => {
  const shadowTheme = useMemo(() => createTheme({ ...theme, components: { Portal: Portal.extend({ defaultProps: { target: portalTarget } }) } }), [portalTarget]);
  const [url, setUrl] = useState(window.location.href);
  const [origin, setOrigin] = useState(window.__ADO_ORIGIN__ || window.location.origin);
  const [dialogOpen, setDialogOpen] = useState(false);

  const systemColorScheme = useColorScheme();

  // ADO marks its dark theme on the project navigation bar. Watch it so a theme change applies without a re-render.
  const [navIsDark, setNavIsDark] = useState(isNavDark);
  useEffect(() => {
    const update = () => setNavIsDark(isNavDark());
    const observer = new MutationObserver(update);
    observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["style", "class"] });
    update();
    return () => observer.disconnect();
  }, []);

  const colorScheme = navIsDark ? "dark" : systemColorScheme;

  // Mantine's colour-scheme rules (e.g. tooltip backgrounds) are written as `[data-mantine-color-scheme] .class`.
  // Selectors inside a shadow root cannot match ancestors outside it, so the attribute set on the host is not
  // enough. Mirror it onto the portal root, which lives inside the shadow tree and contains every popup.
  // `color-scheme` drives light-dark() in our CSS and the browser's default colours (e.g. links, form controls).
  // Container styles reset it with `all: initial`, so set it on the mount point inside the shadow tree.
  useLayoutEffect(() => {
    portalTarget.setAttribute("data-mantine-color-scheme", colorScheme);
    portalTarget.style.colorScheme = colorScheme;
  }, [portalTarget, colorScheme]);

  const onUrlChange = useCallback(() => {
    setUrl(window.location.href);
    setOrigin(window.__ADO_ORIGIN__ || window.location.origin);
  }, []);

  useEffect(() => {
    window.addEventListener("urlChange", onUrlChange);
    return () => window.removeEventListener("urlChange", onUrlChange);
  }, [onUrlChange]);

  // iterationPath captures everything after the team/PROJECT/ prefix, e.g. "Sprint 13" or "2W/Sprint 13"
  const matches = /(?<collection>[\w\-%]+)\/(?<project>[\w\-%]+)\/_sprints\/taskboard\/(?<team>[\w\-%]+)\/[\w\-%]+\/(?<iterationPath>(?:.+\/)?(?:Sprint|Iteration)[\w\-.%()]+)/i.exec(url);

  if (matches?.groups) {
    const collection = decodeURI(matches.groups["collection"] ?? "");
    const project = decodeURI(matches.groups["project"] ?? "");
    const team = decodeURI(matches.groups["team"] ?? "");
    const iterationPath = decodeURIComponent(matches.groups["iterationPath"] ?? "");
    const iterationSegments = iterationPath.split("/");
    const sprint = iterationSegments[iterationSegments.length - 1] ?? iterationPath;
    return (
      <QueryClientProvider client={queryClient}>
        <PlatformProvider value={platformService}>
          <MantineProvider theme={shadowTheme} forceColorScheme={colorScheme} getRootElement={() => host} cssVariablesSelector=":host">
            <button
              type="button"
              onClick={() => setDialogOpen(!dialogOpen)}
              style={{
                height: "32px",
                color: navIsDark ? "rgba(255, 255, 255, 0.85)" : "rgba(0, 0, 0, 0.55)",
                fontSize: "14px",
                margin: "auto 8px auto 0px",
                background: "none",
                backgroundColor: dialogOpen ? "rgb(192, 192, 192)" : "none",
                border: "1px solid var(--mantine-color-default-border)",
                borderColor: "rgb(234, 234, 234)"
              }}
            >
              Reports
            </button>
            <ReportDialog origin={origin} collection={collection} project={project} team={team} sprint={sprint} iterationPath={iterationPath} open={dialogOpen} onCloseClicked={() => setDialogOpen(!dialogOpen)} />
          </MantineProvider>
        </PlatformProvider>
      </QueryClientProvider>
    );
  } else {
    return null;
  }
};
