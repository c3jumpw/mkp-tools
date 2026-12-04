import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // A whole phone's contacts goes to the import in one request (about
    // 0.2 MB for 2,000 people); this leaves room for bigger lists.
    serverActions: { bodySizeLimit: "4mb" },
  },
};

export default nextConfig;
