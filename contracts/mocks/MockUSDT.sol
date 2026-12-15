// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

/// Test-only USDT stand-in. Mirrors the classic Tether behaviour that breaks naive ERC-20 code:
/// transfer / transferFrom / approve return NOTHING, and approve reverts unless the current
/// allowance is zero. Decimals are 6, like the bridged USDT on KUB.
/// Never deployed to mainnet. Testnet only, for the demo.
contract MockUSDT {
    string public constant name = "Mock Tether USD";
    string public constant symbol = "mUSDT";
    uint8 public constant decimals = 6;

    uint256 public totalSupply;
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;

    function mint(address to, uint256 amount) external {
        totalSupply += amount;
        balanceOf[to] += amount;
    }

    function transfer(address to, uint256 amount) external {
        require(balanceOf[msg.sender] >= amount, "balance");
        balanceOf[msg.sender] -= amount;
        balanceOf[to] += amount;
    }

    function approve(address spender, uint256 amount) external {
        require(allowance[msg.sender][spender] == 0 || amount == 0, "reset allowance first");
        allowance[msg.sender][spender] = amount;
    }

    function transferFrom(address from, address to, uint256 amount) external {
        require(balanceOf[from] >= amount, "balance");
        uint256 allowed = allowance[from][msg.sender];
        require(allowed >= amount, "allowance");
        allowance[from][msg.sender] = allowed - amount;
        balanceOf[from] -= amount;
        balanceOf[to] += amount;
    }
}
