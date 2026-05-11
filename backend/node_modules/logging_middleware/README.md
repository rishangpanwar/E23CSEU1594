# logging_middleware

Reusable logging middleware for the Affordmed evaluation.

## Usage

```ts
import { Log, setLoggerConfig } from 'logging_middleware';

setLoggerConfig({
  token: process.env.AFFORDMED_ACCESS_TOKEN || '',
  baseUrl: 'http://4.224.186.213/evaluation-service/logs',
});

await Log('backend', 'info', 'service', 'notifications fetched');
```
