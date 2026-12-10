// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// Fixture for tests/browserEvm.test.ts. Compiled with solc 0.8.24 into Counter.json.
contract Counter {
    error TooLarge(uint256 requested, uint256 limit);

    event Incremented(address indexed by, uint256 newCount);

    address public owner;
    uint256 public count;
    uint256 public immutable limit;

    constructor(uint256 _limit) payable {
        owner = msg.sender;
        limit = _limit;
    }

    function increment(uint256 by) external returns (uint256) {
        require(by > 0, "by must be positive");
        if (count + by > limit) revert TooLarge(count + by, limit);
        count += by;
        emit Incremented(msg.sender, count);
        return count;
    }

    function deposit() external payable {}

    function balance() external view returns (uint256) {
        return address(this).balance;
    }

    function divide(uint256 a, uint256 b) external pure returns (uint256) {
        return a / b;
    }
}
