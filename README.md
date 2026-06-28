# GenLayer Job Status Oracle

A Bradbury Intelligent Contract that checks whether a public job listing is
OPEN, CLOSED, or UNCLEAR. The leader fetches the live page and judges it with
an LLM. Validators independently fetch and judge the same page before the
result can be stored.

## Deployment

- Network: GenLayer Bradbury Testnet (chain ID 4221)
- RPC: https://rpc-bradbury.genlayer.com
- Explorer: https://explorer-bradbury.genlayer.com
- Contract address: [`0x6F739AaeB539Ea4fc44e7E4AC988cFc268949042`](https://explorer-bradbury.genlayer.com/address/0x6F739AaeB539Ea4fc44e7E4AC988cFc268949042)
- Deployment transaction: [`0x707ebf6d80fb4456437cae86a659db89ed56a8c8707144926486f312bca7830e`](https://explorer-bradbury.genlayer.com/tx/0x707ebf6d80fb4456437cae86a659db89ed56a8c8707144926486f312bca7830e) (`FINALIZED`, `AGREE`, `FINISHED_WITH_RETURN`)
- Successful CONTRACT_CALL: [`0xbc34ad466fbb340b63989df058bb5271c8789bc317c00fb1024c79620c343b10`](https://explorer-bradbury.genlayer.com/tx/0xbc34ad466fbb340b63989df058bb5271c8789bc317c00fb1024c79620c343b10) (`FINALIZED`, `AGREE`, `FINISHED_WITH_RETURN`)
- GitHub: https://github.com/Richardweb1/genlayer-job-status-oracle
- Live app: https://genlayer-job-status-oracle.vercel.app/

The project is not considered verified until a real contract call reaches
ACCEPTED with result AGREE and then FINALIZED without an execution revert.
This project completed that lifecycle and stored an `OPEN` verdict with
`check_count` equal to `1` in finalized contract state.

## Architecture

- `job_status_contract.py`: Intelligent Contract with typed class-level storage
- `src/pages/home.tsx`: GenLayerJS reads, writes, and transaction monitoring
- `src/lib/wagmi.ts`: Bradbury wallet configuration

All web and LLM operations run inside the leader and validator functions passed
to `gl.vm.run_nondet_unsafe`. The validator repeats `gl.nondet.web.get` and its
AI judgment. No validator loop is simulated in contract code.
