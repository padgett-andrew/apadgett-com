import type { ImageMetadata } from "astro";
import financeDesktopAccountsDark from "../assets/projects/finance-desktop-accounts-dark.png";
import financeDesktopAccountsLight from "../assets/projects/finance-desktop-accounts-light.png";
import financeDesktopNetworthDark from "../assets/projects/finance-desktop-networth-dark.png";
import financeDesktopNetworthLight from "../assets/projects/finance-desktop-networth-light.png";
import financeDesktopSpendDark from "../assets/projects/finance-desktop-spend-dark.png";
import financeDesktopSpendLight from "../assets/projects/finance-desktop-spend-light.png";
import financeDesktopTargetDark from "../assets/projects/finance-desktop-target-dark.png";
import financeDesktopTargetLight from "../assets/projects/finance-desktop-target-light.png";
import financeDesktopTodayDark from "../assets/projects/finance-desktop-today-dark.png";
import financeDesktopTodayLight from "../assets/projects/finance-desktop-today-light.png";
import financeDesktopXrayDark from "../assets/projects/finance-desktop-xray-dark.png";
import financeDesktopXrayLight from "../assets/projects/finance-desktop-xray-light.png";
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
import kantoreiMobileHome from "../assets/projects/kantorei-mobile-home.png";
import kantoreiMobilePortal from "../assets/projects/kantorei-mobile-portal.png";
import kantoreiPortal from "../assets/projects/kantorei-portal.png";
import macrosLogDark from "../assets/projects/macros-log-dark.png";
import macrosLogLight from "../assets/projects/macros-log-light.png";
import macrosMobileLogDark from "../assets/projects/macros-mobile-log-dark.png";
import macrosMobileLogLight from "../assets/projects/macros-mobile-log-light.png";
import macrosMobileTrainingDark from "../assets/projects/macros-mobile-training-dark.png";
import macrosMobileTrainingLight from "../assets/projects/macros-mobile-training-light.png";
import macrosTrainingDark from "../assets/projects/macros-training-dark.png";
import macrosTrainingLight from "../assets/projects/macros-training-light.png";
import weatherMobileModelsDark from "../assets/projects/weather-mobile-models-dark.png";
import weatherMobileModelsLight from "../assets/projects/weather-mobile-models-light.png";
import weatherMobileOverviewDark from "../assets/projects/weather-mobile-overview-dark.png";
import weatherMobileOverviewLight from "../assets/projects/weather-mobile-overview-light.png";
import weatherModelsDark from "../assets/projects/weather-models-dark.png";
import weatherModelsLight from "../assets/projects/weather-models-light.png";
import weatherOverviewDark from "../assets/projects/weather-overview-dark.png";
import weatherOverviewLight from "../assets/projects/weather-overview-light.png";

export interface ProjectScreen {
  title?: string;
  caption: string;
  alt: string;
  src?: ImageMetadata;
  darkSrc?: ImageMetadata;
  lightSrc?: ImageMetadata;
}

export interface ProjectGallery {
  mobile: ProjectScreen[];
  desktop: ProjectScreen[];
}

export const projectGalleries: Record<string, ProjectGallery> = {
  "personal-finance": {
    mobile: [
      {
        title: "Today",
        caption: "Daily pulse on cash flow, net worth, and spending alerts.",
        darkSrc: financeMobileTodayDark,
        lightSrc: financeMobileTodayLight,
        alt: "Household Finance mobile Today Hub showing Foundation score 81, monthly momentum briefing, and Worth a Look alerts",
      },
      {
        title: "Net Worth",
        caption: "Daily balance history across custom horizons and live market moves.",
        darkSrc: financeMobileNetworthDark,
        lightSrc: financeMobileNetworthLight,
        alt: "Household Finance mobile Net Worth History chart showing balance history curve and live Today's Market Move summary by investment bucket",
      },
      {
        title: "Portfolio X-Ray",
        caption:
          "Investment buckets grouped by horizon with drift summaries and look-through exposure.",
        darkSrc: financeMobileXrayDark,
        lightSrc: financeMobileXrayLight,
        alt: "Household Finance mobile X-Ray view showing investment bucket tabs, bucket drift overview cards, Market Exposure percentage, and global stock and bond weights",
      },
      {
        title: "Target Mix & Rebalancing",
        caption:
          "Per-bucket target weights, drift tracking, and a buy-only rebalancing calculator.",
        darkSrc: financeMobileTargetDark,
        lightSrc: financeMobileTargetLight,
        alt: "Household Finance mobile Asset Mix vs. Target bars with Long-Term Retirement target drift, Edit Targets control, Invest New Cash calculator, and per-holding exclusion controls",
      },
      {
        title: "Spending Pace",
        caption: "Monthly cash flow, fixed-vs-flex split, and cumulative pace.",
        darkSrc: financeMobileSpendDark,
        lightSrc: financeMobileSpendLight,
        alt: "Household Finance mobile Spend view showing net cash flow, savings rate, fixed and flex split, and cumulative Spending Pace curve",
      },
      {
        title: "Accounts",
        caption: "Joint, Primary, and Partner accounts across bank sync and CSV imports.",
        darkSrc: financeMobileAccountsDark,
        lightSrc: financeMobileAccountsLight,
        alt: "Household Finance mobile Accounts view showing summary tiles, Joint banking accounts, and Partner retirement accounts labeled by investment bucket",
      },
    ],
    desktop: [
      {
        title: "Today",
        caption: "Daily pulse on cash flow, net worth, and spending alerts.",
        darkSrc: financeDesktopTodayDark,
        lightSrc: financeDesktopTodayLight,
        alt: "Household Finance desktop Today Hub showing Foundation score 81, monthly momentum summary, Worth a Look alerts, and spending reflection",
      },
      {
        title: "Net Worth",
        caption: "Daily balance history across custom horizons and live market moves.",
        darkSrc: financeDesktopNetworthDark,
        lightSrc: financeDesktopNetworthLight,
        alt: "Household Finance desktop Wealth overview showing net worth breakdown tiles, Net Worth History curve, and live Today's Market Move by investment bucket",
      },
      {
        title: "Portfolio X-Ray",
        caption:
          "Investment buckets grouped by horizon with drift summaries and look-through exposure.",
        darkSrc: financeDesktopXrayDark,
        lightSrc: financeDesktopXrayLight,
        alt: "Household Finance desktop Portfolio X-Ray showing investment bucket tabs, bucket drift cards, invested total, global asset weights, and US vs. international geography",
      },
      {
        title: "Target Mix & Rebalancing",
        caption:
          "Per-bucket target weights, drift tracking, and a buy-only rebalancing calculator.",
        darkSrc: financeDesktopTargetDark,
        lightSrc: financeDesktopTargetLight,
        alt: "Household Finance desktop Asset Mix vs. Target bars with Long-Term Retirement target drift, Edit Targets control, Invest New Cash calculator, and per-holding exclusion controls",
      },
      {
        title: "Spending Pace",
        caption: "Monthly cash flow, fixed-vs-flex split, and cumulative pace.",
        darkSrc: financeDesktopSpendDark,
        lightSrc: financeDesktopSpendLight,
        alt: "Household Finance desktop Spend view showing net cash flow, fixed and flex breakdown, and cumulative Spending Pace curve",
      },
      {
        title: "Accounts",
        caption: "Joint, Primary, and Partner accounts across bank sync and CSV imports.",
        darkSrc: financeDesktopAccountsDark,
        lightSrc: financeDesktopAccountsLight,
        alt: "Household Finance desktop Accounts view showing asset-debt summary tiles, Joint banking accounts, and retirement and brokerage accounts labeled by investment bucket",
      },
    ],
  },
  kantorei: {
    mobile: [
      {
        title: "Public Concert Site",
        caption: "Public concert listings and ticket reservations driven by Google Sheets.",
        src: kantoreiMobileHome,
        alt: "Kantorei mobile homepage featuring concert photography, editorial typography, and Advent concert card",
      },
      {
        title: "Singer Portal",
        caption: "Member score library with director markings and part-specific rehearsal tracks.",
        src: kantoreiMobilePortal,
        alt: "Kantorei mobile Singer Portal showing Concert Scores and Rehearsal Tracks with voice-part filtering",
      },
    ],
    desktop: [
      {
        title: "Public Concert Site",
        caption: "Public concert listings and ticket reservations driven by Google Sheets.",
        src: kantoreiHome,
        alt: "Kantorei public desktop homepage featuring concert photography, editorial typography, and upcoming performance card",
      },
      {
        title: "Singer Portal",
        caption: "Member score library with director markings and part-specific rehearsal tracks.",
        src: kantoreiPortal,
        alt: "Kantorei desktop Singer Portal showing Concert Scores and Rehearsal Tracks arranged in concert order",
      },
    ],
  },
  macros: {
    mobile: [
      {
        title: "Training & Body Trends",
        caption:
          "Smoothed body-weight trend paired with resting heart rate and Strava training load.",
        darkSrc: macrosMobileTrainingDark,
        lightSrc: macrosMobileTrainingLight,
        alt: "Macros mobile Training view showing smoothed body weight trend, daily scale points, and resting heart rate baseline",
      },
      {
        title: "Nutrition Log",
        caption: "Daily meals tracked against a protein floor and flexible ±10% energy band.",
        darkSrc: macrosMobileLogDark,
        lightSrc: macrosMobileLogLight,
        alt: "Macros mobile Log view showing 14-day calorie target range, protein hit markers, and logged meals",
      },
    ],
    desktop: [
      {
        title: "Training & Body Trends",
        caption:
          "Smoothed body-weight trend paired with resting heart rate and Strava training load.",
        darkSrc: macrosTrainingDark,
        lightSrc: macrosTrainingLight,
        alt: "Macros desktop Training view showing 21-day smoothed body weight trend, resting heart rate baseline, and training stimulus",
      },
      {
        title: "Nutrition Log",
        caption: "Daily meals tracked against a protein floor and flexible ±10% energy band.",
        darkSrc: macrosLogDark,
        lightSrc: macrosLogLight,
        alt: "Macros desktop Log view showing 14-day energy band, protein floor cadence, logged meals, and satiety tags",
      },
    ],
  },
  weather: {
    mobile: [
      {
        title: "Today Briefing",
        caption:
          "Precipitation probability split into ensemble agreement and conditional wet intensity.",
        darkSrc: weatherMobileOverviewDark,
        lightSrc: weatherMobileOverviewLight,
        alt: "Minneapolis Weather mobile Today view showing current conditions, precipitation agreement ring, dew point, wind, and 10-day forecast",
      },
      {
        title: "Models & Spread",
        caption: "72-hour precipitation spread fan chart above five-model guidance.",
        darkSrc: weatherMobileModelsDark,
        lightSrc: weatherMobileModelsLight,
        alt: "Minneapolis Weather mobile Models view showing 72-hour P10/P50/P90 precipitation spread chart and five-model comparison",
      },
    ],
    desktop: [
      {
        title: "Today Briefing",
        caption: "Rain odds split into 122-member ensemble agreement and wet-case intensity.",
        darkSrc: weatherOverviewDark,
        lightSrc: weatherOverviewLight,
        alt: "Minneapolis Weather desktop Today view showing current temperature, precipitation agreement ring, dew point, wind, confidence, and 10-day forecast with hourly temperature curve",
      },
      {
        title: "Models & Spread",
        caption: "72-hour ensemble spread fan chart above five-model guidance.",
        darkSrc: weatherModelsDark,
        lightSrc: weatherModelsLight,
        alt: "Minneapolis Weather desktop Models view showing 72-hour precipitation spread fan chart and five-model comparison table",
      },
    ],
  },
};
