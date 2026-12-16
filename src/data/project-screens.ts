import type { ImageMetadata } from "astro";
import financeMobileAccountsDark from "../assets/projects/finance-mobile-accounts-dark.png";
import financeMobileAccountsLight from "../assets/projects/finance-mobile-accounts-light.png";
import financeMobileNetworthDark from "../assets/projects/finance-mobile-networth-dark.png";
import financeMobileNetworthLight from "../assets/projects/finance-mobile-networth-light.png";
import financeMobileSpendDark from "../assets/projects/finance-mobile-spend-dark.png";
import financeMobileSpendLight from "../assets/projects/finance-mobile-spend-light.png";
import financeMobileTargetDark from "../assets/projects/finance-mobile-target-dark.png";
import financeMobileTargetLight from "../assets/projects/finance-mobile-target-light.png";
import financeMobileTodayDark from "../assets/projects/finance-mobile-today-dark.png";
import financeMobileTodayLight from "../assets/projects/finance-mobile-today-light.png";
import financeMobileXrayDark from "../assets/projects/finance-mobile-xray-dark.png";
import financeMobileXrayLight from "../assets/projects/finance-mobile-xray-light.png";
import kantoreiHome from "../assets/projects/kantorei-home.png";
import kantoreiPortal from "../assets/projects/kantorei-portal.png";
import macrosLogDark from "../assets/projects/macros-log-dark.png";
import macrosLogLight from "../assets/projects/macros-log-light.png";
import macrosTrainingDark from "../assets/projects/macros-training-dark.png";
import macrosTrainingLight from "../assets/projects/macros-training-light.png";
import weatherModelsDark from "../assets/projects/weather-models-dark.png";
import weatherModelsLight from "../assets/projects/weather-models-light.png";
import weatherOverviewDark from "../assets/projects/weather-overview-dark.png";
import weatherOverviewLight from "../assets/projects/weather-overview-light.png";

export interface DesktopScreen {
  chromeLabel: string;
  caption: string;
  alt: string;
  src?: ImageMetadata;
  darkSrc?: ImageMetadata;
  lightSrc?: ImageMetadata;
}

export interface MobileScreen {
  title: string;
  caption: string;
  darkSrc: ImageMetadata;
  lightSrc: ImageMetadata;
  alt: string;
}

export const desktopGalleries: Record<string, DesktopScreen[]> = {
  kantorei: [
    {
      chromeLabel: "Public Concert Site",
      src: kantoreiHome,
      alt: "Kantorei public homepage featuring concert photography, editorial typography, and upcoming performance card",
      caption:
        "Public site: Editorial concert season showcase, ticket reservations, and media library fed directly from Google Sheets.",
    },
    {
      chromeLabel: "Singer Portal · Repertoire",
      src: kantoreiPortal,
      alt: "Kantorei authenticated Singer Portal showing Concert Scores and Rehearsal Tracks arranged in concert order",
      caption:
        "Singer Portal: Authenticated music library with director's markings, PDF score previews, and voice-part rehearsal tracks.",
    },
  ],
  macros: [
    {
      chromeLabel: "Training & Body Trends",
      darkSrc: macrosTrainingDark,
      lightSrc: macrosTrainingLight,
      alt: "Macros Training & Body Trends view showing 21-day EWMA body weight trend, resting heart rate baseline, and training stimulus",
      caption:
        "Training & Body Trends: EWMA-smoothed weight curve filters out daily water swings alongside resting heart rate and Strava-synced activity load.",
    },
    {
      chromeLabel: "Nutrition Timeline",
      darkSrc: macrosLogDark,
      lightSrc: macrosLogLight,
      alt: "Macros Nutrition Timeline showing 14-day energy band, protein floor cadence, logged meals, and satiety tags",
      caption:
        "Nutrition Timeline: Tracks daily meals against a protein floor and ±10% flexible energy band with satiety tagging and quick meal logging.",
    },
  ],
  weather: [
    {
      chromeLabel: "Today · PoP Deconstruction",
      darkSrc: weatherOverviewDark,
      lightSrc: weatherOverviewLight,
      alt: "Minneapolis Weather Today view showing live NWS observations, 122-member ensemble agreement, and Why This Forecast breakdown",
      caption:
        "Today & PoP Deconstruction: Breaks precipitation probability into 122-member GEFS/ECMWF/ICON agreement, conditional wet intensity, dew point comfort, and pressure trends.",
    },
    {
      chromeLabel: "Models · 72h Ensemble & 5-Model Lab",
      darkSrc: weatherModelsDark,
      lightSrc: weatherModelsLight,
      alt: "Minneapolis Weather Models view showing 72-hour P10/P50/P90 ensemble spread fan chart and 5-model guidance comparison table",
      caption:
        "Models Lab: 72-hour P10/P50/P90 ensemble spread fan chart paired with side-by-side guidance across NOAA NBM, HRRR, GFS, ECMWF IFS, and ICON.",
    },
  ],
};

export const financeScreens: MobileScreen[] = [
  {
    title: "Today Hub",
    caption:
      "A 10-second daily financial check-in inspired by health trackers: Foundation score ring, momentum briefing, and anomaly alerts instead of noisy spreadsheets.",
    darkSrc: financeMobileTodayDark,
    lightSrc: financeMobileTodayLight,
    alt: "Mobile Today Hub showing Foundation score 81, monthly momentum briefing, and Worth a Look alerts",
  },
  {
    title: "Net Worth History",
    caption:
      "Daily balance history graph with multi-range horizons (1M to ALL), projected net worth tracking, and account-group filtering.",
    darkSrc: financeMobileNetworthDark,
    lightSrc: financeMobileNetworthLight,
    alt: "Mobile Net Worth History chart showing balance history curve and market move summary",
  },
  {
    title: "Advanced X-Ray & Leverage Exposure",
    caption:
      "Advanced Investor Mode segments holdings across account groups (Long-Term Retirement, Medium-Term Growth, Short-Term Stability) and computes leverage-adjusted Market Exposure.",
    darkSrc: financeMobileXrayDark,
    lightSrc: financeMobileXrayLight,
    alt: "Mobile Advanced X-Ray view showing account group tabs, leverage-aware Market Exposure percentage, and global stock and bond weights",
  },
  {
    title: "Asset Mix vs. Target & Rebalancing",
    caption:
      "Look-through breakdown across US Large Core, International Developed, Emerging Markets, Small Core, and Bonds, paired with a buy-only new-cash rebalancing calculator.",
    darkSrc: financeMobileTargetDark,
    lightSrc: financeMobileTargetLight,
    alt: "Mobile Asset Mix vs Target bars, Where to Invest New Cash calculator, and per-holding include/exclude toggles",
  },
  {
    title: "Spend & Monthly Pace",
    caption:
      "Cash-flow budgeting with savings rate, fixed vs. flex split, and a cumulative monthly spending curve compared against projected pace.",
    darkSrc: financeMobileSpendDark,
    lightSrc: financeMobileSpendLight,
    alt: "Mobile Spend view showing net cash flow, savings rate, fixed and flex split, and cumulative monthly spending curve",
  },
  {
    title: "Household Accounts",
    caption:
      "Multi-ownership account directory separating Joint, Primary, and Partner accounts with bank sync, manual accounts, and CSV import.",
    darkSrc: financeMobileAccountsDark,
    lightSrc: financeMobileAccountsLight,
    alt: "Mobile Accounts view showing summary tiles, Joint banking accounts, and Partner 401(k) investments",
  },
];
