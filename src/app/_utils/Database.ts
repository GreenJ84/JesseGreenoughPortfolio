
import { MongoClient } from "mongodb";
import dotenv from "dotenv";
dotenv.config();

// Database connection
export const DB_INFO = {
  name: (() => {
    const configured = process.env.DB_CONN_STRING?.trim();
    const path = configured ? new URL(configured).pathname.slice(1) : '';
    const name = path ? decodeURIComponent(path) : 'PersonalPortfolio';
    if (!/^PersonalPortfolio(?:Dev_[0-9]{8}_[a-f0-9]{8})?$/.test(name)) throw new Error('DB_CONN_STRING contains an unsupported database name');
    // A production-mode local build can target a named development copy. Vercel's
    // production deployment alone is required to use the live database name.
    if (process.env.VERCEL_ENV === 'production' && name !== 'PersonalPortfolio') throw new Error('Production must use PersonalPortfolio');
    return name;
  })(),
  collections: {
    RES: "resume",
    WORK: "work",
    CERT: "certification",
    EDU: "education",
    PROJ: "project",
    SKILL: "skill",
    PDF: "pdfData",
  }
}

// Creating a client is lazy: importing this module never connects or migrates data.
const connectionString = process.env.DB_CONN_STRING?.trim()
  || (process.env.NODE_ENV !== "production" ? "mongodb://localhost:27017" : "");

if (!connectionString) {
  throw new Error("DB_CONN_STRING must be configured in production");
}

const databaseGlobal = globalThis as typeof globalThis & {
  portfolioMongoClient?: MongoClient;
};

const client = databaseGlobal.portfolioMongoClient ?? new MongoClient(connectionString);

// Keep the pool across development hot reloads. Application code must not close it.
if (process.env.NODE_ENV !== "production") {
  databaseGlobal.portfolioMongoClient = client;
}

export const DB = client.db(DB_INFO.name);
