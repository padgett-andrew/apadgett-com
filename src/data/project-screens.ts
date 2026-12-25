import type { ImageMetadata } from "astro";
import designSpecimenDark from "../assets/projects/design-specimen-dark.webp";
import designSpecimenLight from "../assets/projects/design-specimen-light.webp";
import designSpecimenMobileDark from "../assets/projects/design-specimen-mobile-dark.webp";
import designSpecimenMobileLight from "../assets/projects/design-specimen-mobile-light.webp";
import financeDesktopAccountsDark from "../assets/projects/finance-desktop-accounts-dark.webp";
import financeDesktopAccountsLight from "../assets/projects/finance-desktop-accounts-light.webp";
import financeDesktopDecisionsDark from "../assets/projects/finance-desktop-decisions-dark.webp";
import financeDesktopDecisionsLight from "../assets/projects/finance-desktop-decisions-light.webp";
import financeDesktopNetworthDark from "../assets/projects/finance-desktop-networth-dark.webp";
import financeDesktopNetworthLight from "../assets/projects/finance-desktop-networth-light.webp";
import financeDesktopSpendDark from "../assets/projects/finance-desktop-spend-dark.webp";
import financeDesktopSpendLight from "../assets/projects/finance-desktop-spend-light.webp";
import financeDesktopTodayDark from "../assets/projects/finance-desktop-today-dark.webp";
import financeDesktopTodayLight from "../assets/projects/finance-desktop-today-light.webp";
import financeDesktopXrayDark from "../assets/projects/finance-desktop-xray-dark.webp";
import financeDesktopXrayLight from "../assets/projects/finance-desktop-xray-light.webp";
import financeMobileAccountsDark from "../assets/projects/finance-mobile-accounts-dark.webp";
import financeMobileAccountsLight from "../assets/projects/finance-mobile-accounts-light.webp";
import financeMobileDecisionsDark from "../assets/projects/finance-mobile-decisions-dark.webp";
import financeMobileDecisionsLight from "../assets/projects/finance-mobile-decisions-light.webp";
import financeMobileNetworthDark from "../assets/projects/finance-mobile-networth-dark.webp";
import financeMobileNetworthLight from "../assets/projects/finance-mobile-networth-light.webp";
import financeMobileSpendDark from "../assets/projects/finance-mobile-spend-dark.webp";
import financeMobileSpendLight from "../assets/projects/finance-mobile-spend-light.webp";
import financeMobileTodayDark from "../assets/projects/finance-mobile-today-dark.webp";
import financeMobileTodayLight from "../assets/projects/finance-mobile-today-light.webp";
import financeMobileXrayDark from "../assets/projects/finance-mobile-xray-dark.webp";
import financeMobileXrayLight from "../assets/projects/finance-mobile-xray-light.webp";
import kantoreiConcerts from "../assets/projects/kantorei-concerts.webp";
import kantoreiMobilePortal from "../assets/projects/kantorei-mobile-portal.webp";
import kantoreiMobilePortalDashboard from "../assets/projects/kantorei-mobile-portal-dashboard.webp";
import kantoreiPortal from "../assets/projects/kantorei-portal.webp";
import macrosLogDark from "../assets/projects/macros-log-dark.webp";
import macrosLogLight from "../assets/projects/macros-log-light.webp";
import macrosMobileLogDark from "../assets/projects/macros-mobile-log-dark.webp";
import macrosMobileLogLight from "../assets/projects/macros-mobile-log-light.webp";
import macrosMobileTodayDark from "../assets/projects/macros-mobile-today-dark.webp";
import macrosMobileTodayLight from "../assets/projects/macros-mobile-today-light.webp";
import macrosMobileTrainingDark from "../assets/projects/macros-mobile-training-dark.webp";
import macrosMobileTrainingLight from "../assets/projects/macros-mobile-training-light.webp";
import macrosTodayDark from "../assets/projects/macros-today-dark.webp";
import macrosTodayLight from "../assets/projects/macros-today-light.webp";
import macrosTrainingDark from "../assets/projects/macros-training-dark.webp";
import macrosTrainingLight from "../assets/projects/macros-training-light.webp";
import weatherMobileModelsDark from "../assets/projects/weather-mobile-models-dark.webp";
import weatherMobileModelsLight from "../assets/projects/weather-mobile-models-light.webp";
import weatherMobileOverviewDark from "../assets/projects/weather-mobile-overview-dark.webp";
import weatherMobileOverviewLight from "../assets/projects/weather-mobile-overview-light.webp";
import weatherMobileRadarDark from "../assets/projects/weather-mobile-radar-dark.webp";
import weatherMobileRadarLight from "../assets/projects/weather-mobile-radar-light.webp";
import weatherModelsDark from "../assets/projects/weather-models-dark.webp";
import weatherModelsLight from "../assets/projects/weather-models-light.webp";
import weatherOverviewDark from "../assets/projects/weather-overview-dark.webp";
import weatherOverviewLight from "../assets/projects/weather-overview-light.webp";
import weatherRadarDark from "../assets/projects/weather-radar-dark.webp";
import weatherRadarLight from "../assets/projects/weather-radar-light.webp";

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

export const designSpecimenScreen: ProjectScreen = {
  title: "@apadgett/design Specimen",
  caption: "Interactive Dark and Light split-screen comparator and five-mineral accent system.",
  darkSrc: designSpecimenDark,
  lightSrc: designSpecimenLight,
  alt: "@apadgett/design interactive specimen showing Dark and Light 50/50 split-screen surface ladder comparator and five signature mineral accents",
};

export const designSpecimenMobileScreen: ProjectScreen = {
  title: "@apadgett/design Mobile Specimen",
  caption: "Mobile view of the Dark and Light surface ladder and Mineral Blue controls.",
  darkSrc: designSpecimenMobileDark,
  lightSrc: designSpecimenMobileLight,
  alt: "@apadgett/design mobile specimen showing Mineral Blue controls, warm surface tokens, and the Dark and Light parity comparator",
};

export const projectGalleries: Record<string, ProjectGallery> = {
  "personal-finance": {
    mobile: [
      {
        title: "Today",
        caption:
          "Daily pulse on cash flow, net worth, live retirement snapshot, and multi-persona switcher.",
        darkSrc: financeMobileTodayDark,
        lightSrc: financeMobileTodayLight,
        alt: "Household Finance mobile Today Hub showing Foundation score 81, monthly momentum briefing, Worth a Look alerts, and multi-persona demo bar",
      },
      {
        title: "Retirement Strategy Lab",
        caption:
          "Local WebAssembly optimizer comparing Roth ladders, Social Security timing, and annuities.",
        darkSrc: financeMobileDecisionsDark,
        lightSrc: financeMobileDecisionsLight,
        alt: "Household Finance mobile Retirement Strategy Lab showing Rust and WebAssembly optimization recommendation for a 12 percent Roth ladder",
      },
      {
        title: "Net Worth",
        caption: "Daily balance history across custom horizons and live market moves.",
        darkSrc: financeMobileNetworthDark,
        lightSrc: financeMobileNetworthLight,
        alt: "Household Finance mobile Net Worth History chart showing balance history curve and live market moves by investment bucket",
      },
      {
        title: "Look-Through Portfolio",
        caption:
          "True stock, bond, and regional exposure across retirement and brokerage accounts.",
        darkSrc: financeMobileXrayDark,
        lightSrc: financeMobileXrayLight,
        alt: "Household Finance mobile Look-Through Portfolio view showing investment bucket tabs, drift overview cards, and underlying stock and bond weights",
      },
      {
        title: "Spending Pace",
        caption:
          "Monthly cash flow, fixed vs. discretionary spend, and reconciled category budgets.",
        darkSrc: financeMobileSpendDark,
        lightSrc: financeMobileSpendLight,
        alt: "Household Finance mobile Spend view showing net cash flow, savings rate, fixed and flexible breakdown, and category progress bars",
      },
      {
        title: "Accounts",
        caption: "Joint and individual accounts across bank sync and CSV imports.",
        darkSrc: financeMobileAccountsDark,
        lightSrc: financeMobileAccountsLight,
        alt: "Household Finance mobile Accounts view showing joint banking and partner retirement accounts labeled by investment bucket",
      },
    ],
    desktop: [
      {
        title: "Today",
        caption:
          "Daily pulse on cash flow, net worth, live retirement snapshot, and multi-persona switcher.",
        darkSrc: financeDesktopTodayDark,
        lightSrc: financeDesktopTodayLight,
        alt: "Household Finance desktop Today Hub showing Foundation score 81, Worth a Look alerts, Retirement Strategy snapshot card, and net worth sparkline",
      },
      {
        title: "Retirement Strategy Lab",
        caption:
          "Local WebAssembly optimizer comparing Roth ladders, Social Security timing, and annuities.",
        darkSrc: financeDesktopDecisionsDark,
        lightSrc: financeDesktopDecisionsLight,
        alt: "Household Finance desktop Retirement Strategy Lab showing balanced 12 percent Roth ladder recommendation cutting lifetime taxes by 205,000 dollars and portfolio comparison curves",
      },
      {
        title: "Net Worth",
        caption: "Daily balance history across custom horizons and live market moves.",
        darkSrc: financeDesktopNetworthDark,
        lightSrc: financeDesktopNetworthLight,
        alt: "Household Finance desktop Wealth overview showing net worth breakdown tiles, Net Worth History curve, and live market move by bucket",
      },
      {
        title: "Look-Through Portfolio",
        caption:
          "True stock, bond, and regional exposure across retirement and brokerage accounts.",
        darkSrc: financeDesktopXrayDark,
        lightSrc: financeDesktopXrayLight,
        alt: "Household Finance desktop Look-Through Portfolio showing investment bucket drift cards, invested total, and decomposed US, international, and bond weights",
      },
      {
        title: "Spending Pace",
        caption:
          "Monthly cash flow, fixed vs. discretionary spend, and reconciled category budgets.",
        darkSrc: financeDesktopSpendDark,
        lightSrc: financeDesktopSpendLight,
        alt: "Household Finance desktop Spend view showing net cash flow, savings rate, fixed and flexible split, and category budgets",
      },
      {
        title: "Accounts",
        caption: "Joint and individual accounts across bank sync and CSV imports.",
        darkSrc: financeDesktopAccountsDark,
        lightSrc: financeDesktopAccountsLight,
        alt: "Household Finance desktop Accounts view showing asset-debt summary tiles, Joint banking accounts, and partner retirement accounts",
      },
    ],
  },
  weather: {
    mobile: [
      {
        title: "Active Storm Briefing",
        caption:
          "Sky-reactive hero with active NWS alerts, 122-member rain agreement, and expected intensity.",
        darkSrc: weatherMobileOverviewDark,
        lightSrc: weatherMobileOverviewLight,
        alt: "Weather mobile Today briefing during an active Boston storm showing Flood Warning banners, 61 degree rain conditions, and 100 percent precipitation agreement ring",
      },
      {
        title: "Sandwiched Live Radar",
        caption:
          "NEXRAD storm echoes and alert polygons layered beneath crisp city and road labels.",
        darkSrc: weatherMobileRadarDark,
        lightSrc: weatherMobileRadarLight,
        alt: "Weather mobile Storm Map showing live NEXRAD precipitation bands and Flood Warning polygon sandwiched under legible city labels",
      },
      {
        title: "96h Ensemble Spread",
        caption:
          "Smooth 10th, 50th, and 90th percentile precipitation fan chart alongside five models.",
        darkSrc: weatherMobileModelsDark,
        lightSrc: weatherMobileModelsLight,
        alt: "Weather mobile Models view showing 96-hour cumulative precipitation spread fan chart and five-model comparison",
      },
    ],
    desktop: [
      {
        title: "Active Storm Briefing",
        caption:
          "Sky-reactive hero with active NWS alerts, 122-member rain agreement, and 12-hour outlook.",
        darkSrc: weatherOverviewDark,
        lightSrc: weatherOverviewLight,
        alt: "Weather desktop Today view during an active Boston storm showing NWS alerts, 61 degree Light Rain hero, 100 percent precipitation agreement ring, 12-hour forecast strip, and live radar preview",
      },
      {
        title: "Sandwiched Live Radar",
        caption:
          "NEXRAD storm echoes and alert polygons layered beneath crisp city and road labels.",
        darkSrc: weatherRadarDark,
        lightSrc: weatherRadarLight,
        alt: "Weather desktop Storm Map showing live NEXRAD precipitation reflectivity and Flood Warning polygon sandwiched between base geography and crisp highway and city labels",
      },
      {
        title: "96h Ensemble Spread",
        caption:
          "Smooth 10th, 50th, and 90th percentile precipitation fan chart alongside five models.",
        darkSrc: weatherModelsDark,
        lightSrc: weatherModelsLight,
        alt: "Weather desktop Models view showing smooth 96-hour liquid precipitation spread fan chart and five-model comparison table across NBM, HRRR, GFS, ECMWF, and ICON",
      },
    ],
  },
  macros: {
    mobile: [
      {
        title: "Today Hub",
        caption:
          "Daily consistency ring, flexible ±10% calorie band, protein floor, and hydration.",
        darkSrc: macrosMobileTodayDark,
        lightSrc: macrosMobileTodayLight,
        alt: "Macros mobile Today hub showing 96 consistency score, quick favorite chips, terracotta calorie progress band, and protein floor",
      },
      {
        title: "Nutrition Log",
        caption:
          "14-day calorie target range, protein hit markers, and local-timezone logged meals.",
        darkSrc: macrosMobileLogDark,
        lightSrc: macrosMobileLogLight,
        alt: "Macros mobile Log view showing 14-day calorie bars inside the target band, protein hit dots, and daytime logged meals",
      },
      {
        title: "Training & Body Trends",
        caption:
          "21-day smoothed body-weight trend paired with resting heart rate and movement strip.",
        darkSrc: macrosMobileTrainingDark,
        lightSrc: macrosMobileTrainingLight,
        alt: "Macros mobile Training view showing smoothed body-weight curve, 54 bpm resting heart rate baseline, and 7-day movement strip",
      },
    ],
    desktop: [
      {
        title: "Today Hub",
        caption:
          "Daily consistency ring, flexible ±10% calorie band, protein floor, and hydration.",
        darkSrc: macrosTodayDark,
        lightSrc: macrosTodayLight,
        alt: "Macros desktop Today view showing 96 consistency score, instant edge demo bar, terracotta calorie band, protein floor, and hydration meters",
      },
      {
        title: "Nutrition Log",
        caption:
          "14-day calorie target range, protein hit markers, and local-timezone logged meals.",
        darkSrc: macrosLogDark,
        lightSrc: macrosLogLight,
        alt: "Macros desktop Log view showing 14-day terracotta calorie target bars, protein hit markers, and daytime logged meals with satiety tags",
      },
      {
        title: "Training & Body Trends",
        caption:
          "21-day smoothed body-weight trend paired with resting heart rate and movement strip.",
        darkSrc: macrosTrainingDark,
        lightSrc: macrosTrainingLight,
        alt: "Macros desktop Training view showing 21-day smoothed body weight trend, resting heart rate baseline, and 7-day cardio and strength movement strip",
      },
    ],
  },
  kantorei: {
    mobile: [
      {
        title: "Singer Portal — Music Library",
        caption:
          "Member score library with director markings and voice-part rehearsal track filters.",
        src: kantoreiMobilePortal,
        alt: "Kantorei mobile Singer Portal showing Concert Scores and Rehearsal Tracks with fictional Soprano 1 persona and voice-part filter",
      },
      {
        title: "Singer Portal — Call Sheet",
        caption: "Rehearsal call sheet, digital score count, and one-tap calendar sync.",
        src: kantoreiMobilePortalDashboard,
        alt: "Kantorei mobile Singer Portal call sheet showing welcome message for fictional persona, calendar sync action, and digital score library shortcut",
      },
    ],
    desktop: [
      {
        title: "Public Concert Site",
        caption: "Concert programs and embedded ticketing driven directly from Google Sheets.",
        src: kantoreiConcerts,
        alt: "Kantorei desktop Concerts and Tickets page showing Navy, Copper, and Ivory concert-program typography and upcoming performance schedule",
      },
      {
        title: "Singer Portal — Music Library",
        caption: "Member score library with director markings and voice-part rehearsal tracks.",
        src: kantoreiPortal,
        alt: "Kantorei desktop Singer Portal showing all eight navigation items, Concert Scores and Rehearsal Tracks, and fictional Soprano 1 persona bar",
      },
    ],
  },
};
