# Infrastructure

## Local configuration

All defaults work without environment files. To override them copy the root, backend or frontend `.env.example` to `.env` in the corresponding directory. Start from the repository root. The root file configures Compose. FastAPI reads backend/.env and Vite reads frontend/.env. Restart affected processes after changes.

- Local Boto3 clients use dummy signing values and default to http://localhost:4566. Set AWS_REGION, AWS_ENDPOINT_URL, BEDROCK_ENDPOINT_URL and DYNAMODB_TABLE on the backend to change this.
- The initialization script creates BelowZeroGames with string key game_id. Each item holds a numeric revision and the complete Pydantic state as JSON.
- FRONTEND_ORIGIN controls CORS. VITE_API_BASE_URL is public and must point at the API root without a trailing slash. Never put credentials in Vite variables.
- The Compose network exposes Floci on loopback only. The ordinary game uses FastAPI directly and runs without Docker socket access.

## Crew inference

**Simulated AI** is the default. Floci receives one Converse call in stub mode. Its canned reply is discarded and local Python rules generate each line and assignment. No model provider is contacted.

**Live proxy** requires a running OpenAI-compatible chat completions service. In the root .env set BEDROCK_MODE=proxy, PROXY_URL to the provider's base URL including /v1, PROXY_MODEL to the upstream model name, and PROXY_API_KEY only if needed. In backend/.env set BEDROCK_MODE=proxy and BEDROCK_MODEL_ID to the provider's model name. Keep BEDROCK_ENDPOINT_URL pointed at Floci. Run `make infra` to apply the changed Compose settings and restart the backend. For native Floci export FLOCI_SERVICES_BEDROCK_RUNTIME_BACKEND=proxy, FLOCI_SERVICES_BEDROCK_RUNTIME_PROXY_URL, FLOCI_SERVICES_BEDROCK_RUNTIME_PROXY_DEFAULT_MODEL and optionally FLOCI_SERVICES_BEDROCK_RUNTIME_PROXY_API_KEY in the emulator environment. The provider receives game data and may charge for inference. See [Floci Bedrock Runtime](https://floci.io/floci/services/bedrock-runtime/).

**Simulated fallback** appears after timeouts, malformed batches, invalid jobs, inconsistent decisions or unaffordable proposals. Check the API logs for the exception type. The SDK uses one attempt with a one-second connection and six-second read timeout.

## Local Lambda path

With Docker Engine on Linux, Compose and AWS SAM CLI installed, run `make lambda` in stub mode. The Makefile also recognizes a project-local SAM CLI at `.aws-sam/cli/bin/sam`. Check that `docker ps` succeeds first. If the current shell predates your Docker group membership, open a new login session or run `newgrp docker` before starting. This explicitly mounts the host Docker socket for [Floci Lambda](https://floci.io/floci/services/lambda/). Socket access grants broad host control. Use a trusted local machine. The target builds a Python 3.13 bundle, creates a temporary Lambda and HTTP API, plays a seven-day campaign through the gateway, checks the simulated Bedrock response source and saved victory summary, then removes the temporary function and API. The test game stays in DynamoDB. Run `make stop` afterward to remove the socket-enabled container. The first run needs internet access to fetch runtime images and packages.

## AWS deployment

Use a separate AWS environment and obtain deployment authorization before creating paid resources. Run from the repository root with Docker, SAM CLI and configured AWS CLI credentials. Choose a regional, directly invokable foundation model that supports Converse and is enabled for the account. The policy scopes invocation to that model. Cross-region inference profiles require separate IAM configuration.

1. Connect the repository to Amplify Hosting as a monorepo with app root `frontend`. Set AMPLIFY_MONOREPO_APP_ROOT to frontend. The root amplify.yml builds frontend/dist. Record the HTTPS origin without a trailing slash.
2. Clear local endpoint overrides from your shell. Run the following commands.

```sh
sam validate --lint -t infrastructure/sam-template.yaml
make package
sam deploy --guided --template-file .aws-sam/build/template.yaml
```

3. Supply FrontendOrigin and ModelId when prompted. Review the change set and IAM role creation. The template provisions the HTTP API, Lambda, logging permissions, DynamoDB table and Bedrock permissions. The table name must be free in the target region. Production uses IAM credentials and real Converse calls. Successful replies show **Amazon Bedrock**. Failures use the labeled fallback.
4. Set VITE_API_BASE_URL to the ApiUrl stack output in Amplify and rebuild. Test the deployed /docs endpoint and play a campaign. Restrict access and request rates before wider distribution. The MVP has no accounts, anyone with a game ID can play that save, and public inference can incur costs.
5. To retire a demo stack, export any wanted campaigns first. Removing the stack also deletes the table. Remove the Amplify app separately.
