#!/usr/bin/env node

import { loadSettings } from "./config";
import { createApp } from "./ui/app";

createApp(loadSettings()).start();
