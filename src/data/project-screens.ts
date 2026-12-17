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
      src: kantoreiHome,
      alt: "Kantorei public homepage featuring concert photography, editorial typography, and upcoming performance card",
      caption: "Public concert listings and ticket reservations driven by Google Sheets.",
    },
    {
      src: kantoreiPortal,
      alt: "Kantorei authenticated Singer Portal showing Concert Scores and Rehearsal Tracks arranged in concert order",
      caption: "Member score library with director markings and part-specific rehearsal tracks.",
    },
  ],
  macros: [
    {
      darkSrc: macrosTrainingDark,
      lightSrc: macrosTrainingLight,
      alt: "Macros Training & Body Trends view showing 21-day smoothed body weight trend, resting heart rate baseline, and training stimulus",
      caption: "Smoothed body-weight trend paired with resting heart rate and Strava training load.",
    },
    {
      darkSrc: macrosLogDark,
      lightSrc: macrosLogLight,
      alt: "Macros Nutrition Timeline showing 14-day energy band, protein floor cadence, logged meals, and satiety tags",
      caption: "Daily meals tracked against a protein floor and flexible ±10% energy band.",
    },
  ],
  weather: [
    {
      darkSrc: weatherOverviewDark,
      lightSrc: weatherOverviewLight,
      alt: "Minneapolis Weather Today view showing live NWS observations, 122-member ensemble agreement, and Why This Forecast breakdown",
      caption: "Rain odds split into 122-member ensemble agreement and wet-case intensity.",
    },
    {
      darkSrc: weatherModelsDark,
      lightSrc: weatherModelsLight,
      alt: "Minneapolis Weather Models view showing 72-hour P10/P50/P90 ensemble spread fan chart and 5-model guidance comparison table",
      caption: "72-hour ensemble spread fan chart above five-model guidance.",
    },
  ],
};

export const financeScreens: MobileScreen[] = [
  {
    title: "Today",
    caption: "Daily pulse on cash flow, net worth, and spending alerts.",
    darkSrc: financeMobileTodayDark,
    lightSrc: financeMobileTodayLight,
    alt: "Mobile Today Hub showing Foundation score 81, monthly momentum briefing, and Worth a Look alerts",
  },
  {
    title: "Net Worth",
    caption: "Daily balance history across custom horizons and account groups.",
    darkSrc: financeMobileNetworthDark,
    lightSrc: financeMobileNetworthLight,
    alt: "Mobile Net Worth History chart showing balance history curve and market move summary",
  },
  {
    title: "Portfolio X-Ray",
    caption: "Holdings grouped by horizon with leverage-adjusted market exposure.",
    darkSrc: financeMobileXrayDark,
    lightSrc: financeMobileXrayLight,
    alt: "Mobile Advanced X-Ray view showing account group tabs, leverage-aware Market Exposure percentage, and global stock and bond weights",
  },
  {
    title: "Target Mix & Rebalancing",
    caption: "Look-through global asset weights with a buy-only rebalancing calculator.",
    darkSrc: financeMobileTargetDark,
    lightSrc: financeMobileTargetLight,
    alt: "Mobile Asset Mix vs Target bars, Where to Invest New Cash calculator, and per-holding include/exclude toggles",
  },
  {
    title: "Spending Pace",
    caption: "Monthly cash flow, fixed-vs-flex split, and cumulative pace.",
    darkSrc: financeMobileSpendDark,
    lightSrc: financeMobileSpendLight,
    alt: "Mobile Spend view showing net cash flow, savings rate, fixed and flex split, and cumulative monthly spending curve",
  },
  {
    title: "Accounts",
    caption: "Joint, Primary, and Partner accounts across bank sync and CSV imports.",
    darkSrc: financeMobileAccountsDark,
    lightSrc: financeMobileAccountsLight,
    alt: "Mobile Accounts view showing summary tiles, Joint banking accounts, and Partner 401(k) investments",
  },
];
