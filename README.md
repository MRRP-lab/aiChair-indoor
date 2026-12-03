# MRRP AI Chair App

## Installation

`npm install`

## Building

**How to build locally**
- Set up an `.env` file with an `EXPO_TOKEN`.
 - *Create an `EXPO_TOKEN` on your expo account.*
- Build the docker image: `docker build -t expo-eas-builder .`.
 - *Only need to run this command once. You can change the build type in the Dockerfile itself.*
- Build the app:
 - On Windows: `npm run build:local:win`
 - On Linux: `npm run build:local:linux`

## Testing

`npm test`
