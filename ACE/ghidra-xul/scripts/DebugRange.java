// DebugRange - print the function and instructions around each address in addresses.txt.
import ghidra.app.script.GhidraScript;
import ghidra.program.model.address.Address;
import ghidra.program.model.listing.Function;
import ghidra.program.model.listing.Instruction;
import ghidra.program.model.listing.Listing;
import java.nio.file.Files;
import java.nio.file.Path;

public class DebugRange extends GhidraScript {

    @Override
    public void run() throws Exception {
        for (String line : Files.readAllLines(Path.of("C:/Users/an06s/AppData/Local/Temp/addresses.txt"))) {
            line = line.trim();
            if (line.isEmpty() || line.startsWith("#")) continue;
            String hex = (line.startsWith("0x") || line.startsWith("0X")) ? line.substring(2) : line;
            Address start = toAddr(Long.parseLong(hex, 16));
            println("===== ADDR " + start);
            Function f = getFunctionAt(start);
            println("functionAt=" + (f == null ? "null" : f.getEntryPoint() + " " + f.getName() + " body=" + f.getBody()));
            Function c = getFunctionContaining(start);
            println("containing=" + (c == null ? "null" : c.getEntryPoint() + " " + c.getName() + " body=" + c.getBody()));
            Listing listing = currentProgram.getListing();
            Instruction ins = listing.getInstructionAt(start);
            println("instructionAt=" + ins);
            if (ins == null) {
                ghidra.app.cmd.disassemble.DisassembleCommand cmd =
                        new ghidra.app.cmd.disassemble.DisassembleCommand(start, null, false);
                cmd.enableCodeAnalysis(false);
                cmd.applyTo(currentProgram, monitor);
                println("after disassemble: " + listing.getInstructionAt(start));
                ins = listing.getInstructionAt(start);
            }
            int n = 0;
            Instruction cur = ins;
            while (cur != null && n < 40) {
                println("  " + cur.getAddress() + "  " + cur);
                cur = listing.getInstructionAfter(cur.getAddress());
                n++;
            }
        }
    }
}