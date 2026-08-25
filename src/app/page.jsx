"use client";

import * as React from "react";
import { Header } from "@/components/sections/Header";
import { Hero } from "@/components/sections/Hero";
import { FeatureGrid } from "@/components/sections/FeatureGrid";
import { WhatWeAre } from "@/components/sections/WhatWeAre";
import { ThreeSteps } from "@/components/sections/ThreeSteps";
import { ComparisonMatrix } from "@/components/sections/ComparisonMatrix";
import { FAQ } from "@/components/sections/FAQ";
import { Footer } from "@/components/sections/Footer";

export default function HomePage() {
  const [gatewayMode, setGatewayMode] = React.useState("local");

  const handleToggleGateway = (mode) => {
    setGatewayMode(mode);
  };

  return (
    <main className="min-h-screen bg-[#f6f6f6] text-foreground selection:bg-primary/20 selection:text-primary">
      {/* Open Analytics Compact Glass Pill Header */}
      <Header />

      {/* Hero Overview */}
      <Hero gatewayMode={gatewayMode} onToggleGateway={handleToggleGateway} />

      {/* 6-Card Feature Bento Grid (matching exact OA screenshot) */}
      <FeatureGrid />

      {/* Four Core Architectural Pillars */}
      <WhatWeAre />

      {/* Three Steps Section */}
      <ThreeSteps />

      {/* Full Comparison Matrix */}
      <ComparisonMatrix />

      {/* FAQ */}
      <FAQ />

      {/* Clean Native Footer */}
      <Footer />
    </main>
  );
}
