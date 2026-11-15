// =============================================================================
// Curated Problem Catalog Data (~60 Foundational Problems)
// =============================================================================

export interface CatalogProblemItem {
  id?: string;
  title: string;
  difficulty: "EASY" | "MEDIUM" | "HARD";
  topicTags: string[];
  patternTag: string;
  summary: string;
  leetcodeQuestionId?: number;
  url?: string | null;
}

export function getLeetCodeProblemUrl(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^\w\s-]/g, "")
    .replace(/\s+/g, "-");
  return `https://leetcode.com/problems/${slug}/`;
}

const RAW_CURATED_PROBLEMS: CatalogProblemItem[] = [
  // --- Arrays & Hashing ---
  {
    title: "Contains Duplicate",
    difficulty: "EASY",
    topicTags: ["Array", "Hash Table"],
    patternTag: "hash-map-lookup",
    summary: "Given an integer array nums, return true if any value appears at least twice in the array, and return false if every element is distinct.",
    leetcodeQuestionId: 217,
  },
  {
    title: "Valid Anagram",
    difficulty: "EASY",
    topicTags: ["String", "Hash Table"],
    patternTag: "frequency-counting",
    summary: "Given two strings s and t, return true if t is an anagram of s, and false otherwise.",
    leetcodeQuestionId: 242,
  },
  {
    title: "Two Sum",
    difficulty: "EASY",
    topicTags: ["Array", "Hash Table"],
    patternTag: "complement-hash-map",
    summary: "Given an array of integers nums and an integer target, return indices of the two numbers such that they add up to target.",
    leetcodeQuestionId: 1,
  },
  {
    title: "Group Anagrams",
    difficulty: "MEDIUM",
    topicTags: ["Array", "Hash Table", "String"],
    patternTag: "hash-map-categorization",
    summary: "Given an array of strings strs, group the anagrams together. You can return the answer in any order.",
    leetcodeQuestionId: 49,
  },
  {
    title: "Top K Frequent Elements",
    difficulty: "MEDIUM",
    topicTags: ["Array", "Hash Table", "Heap (Priority Queue)"],
    patternTag: "bucket-sort-or-heap",
    summary: "Given an integer array nums and an integer k, return the k most frequent elements. You may return the answer in any order.",
    leetcodeQuestionId: 347,
  },
  {
    title: "Longest Consecutive Sequence",
    difficulty: "MEDIUM",
    topicTags: ["Array", "Hash Table"],
    patternTag: "hash-set-sequence",
    summary: "Given an unsorted array of integers nums, return the length of the longest consecutive elements sequence in O(n) time.",
    leetcodeQuestionId: 128,
  },

  // --- Two Pointers ---
  {
    title: "Valid Palindrome",
    difficulty: "EASY",
    topicTags: ["Two Pointers", "String"],
    patternTag: "two-pointers-opposite-ends",
    summary: "A phrase is a palindrome if, after converting all uppercase letters into lowercase and removing all non-alphanumeric characters, it reads the same forward and backward.",
    leetcodeQuestionId: 125,
  },
  {
    title: "Two Sum II - Input Array Is Sorted",
    difficulty: "MEDIUM",
    topicTags: ["Array", "Two Pointers", "Binary Search"],
    patternTag: "two-pointers-converging",
    summary: "Given a 1-indexed array of integers numbers that is already sorted in non-decreasing order, find two numbers such that they add up to a specific target number.",
    leetcodeQuestionId: 167,
  },
  {
    title: "3Sum",
    difficulty: "MEDIUM",
    topicTags: ["Array", "Two Pointers", "Sorting"],
    patternTag: "two-pointers-sorted-search",
    summary: "Given an integer array nums, return all the triplets [nums[i], nums[j], nums[k]] such that i != j, i != k, and j != k, and nums[i] + nums[j] + nums[k] == 0.",
    leetcodeQuestionId: 15,
  },
  {
    title: "Container With Most Water",
    difficulty: "MEDIUM",
    topicTags: ["Array", "Two Pointers", "Greedy"],
    patternTag: "two-pointers-greedy-shrink",
    summary: "Given an integer array height of length n, find two lines that together with the x-axis form a container, such that the container contains the most water.",
    leetcodeQuestionId: 11,
  },
  {
    title: "Trapping Rain Water",
    difficulty: "HARD",
    topicTags: ["Array", "Two Pointers", "Stack"],
    patternTag: "two-pointers-elevation-bounds",
    summary: "Given n non-negative integers representing an elevation map where the width of each bar is 1, compute how much water it can trap after raining.",
    leetcodeQuestionId: 42,
  },

  // --- Sliding Window ---
  {
    title: "Best Time to Buy and Sell Stock",
    difficulty: "EASY",
    topicTags: ["Array", "Dynamic Programming"],
    patternTag: "sliding-window-running-min",
    summary: "You are given an array prices where prices[i] is the price of a given stock on the ith day. Maximize profit by choosing a single day to buy and a different day in the future to sell.",
    leetcodeQuestionId: 121,
  },
  {
    title: "Longest Substring Without Repeating Characters",
    difficulty: "MEDIUM",
    topicTags: ["Hash Table", "String", "Sliding Window"],
    patternTag: "sliding-window-dynamic",
    summary: "Given a string s, find the length of the longest substring without repeating characters.",
    leetcodeQuestionId: 3,
  },
  {
    title: "Longest Repeating Character Replacement",
    difficulty: "MEDIUM",
    topicTags: ["Hash Table", "String", "Sliding Window"],
    patternTag: "sliding-window-max-frequency",
    summary: "You are given a string s and an integer k. Choose any character and change it up to k times. Return the length of the longest substring containing the same letter you can make.",
    leetcodeQuestionId: 424,
  },
  {
    title: "Minimum Window Substring",
    difficulty: "HARD",
    topicTags: ["Hash Table", "String", "Sliding Window"],
    patternTag: "sliding-window-exact-match",
    summary: "Given two strings s and t of lengths m and n respectively, return the minimum window substring of s such that every character in t (including duplicates) is included in the window.",
    leetcodeQuestionId: 76,
  },

  // --- Stack ---
  {
    title: "Valid Parentheses",
    difficulty: "EASY",
    topicTags: ["String", "Stack"],
    patternTag: "stack-matching",
    summary: "Given a string s containing just the characters '(', ')', '{', '}', '[' and ']', determine if the input string is valid.",
    leetcodeQuestionId: 20,
  },
  {
    title: "Min Stack",
    difficulty: "MEDIUM",
    topicTags: ["Stack", "Design"],
    patternTag: "stack-auxiliary-state",
    summary: "Design a stack that supports push, pop, top, and retrieving the minimum element in constant time.",
    leetcodeQuestionId: 155,
  },
  {
    title: "Evaluate Reverse Polish Notation",
    difficulty: "MEDIUM",
    topicTags: ["Array", "Math", "Stack"],
    patternTag: "stack-operand-evaluation",
    summary: "Evaluate the value of an arithmetic expression in Reverse Polish Notation (valid operators: +, -, *, /).",
    leetcodeQuestionId: 150,
  },
  {
    title: "Daily Temperatures",
    difficulty: "MEDIUM",
    topicTags: ["Array", "Stack", "Monotonic Stack"],
    patternTag: "monotonic-stack-next-greater",
    summary: "Given an array of integers temperatures represents the daily temperatures, return an array answer such that answer[i] is the number of days you have to wait after the ith day to get a warmer temperature.",
    leetcodeQuestionId: 739,
  },
  {
    title: "Largest Rectangle in Histogram",
    difficulty: "HARD",
    topicTags: ["Array", "Stack", "Monotonic Stack"],
    patternTag: "monotonic-stack-area-bounds",
    summary: "Given an array of integers heights representing the histogram's bar height where the width of each bar is 1, return the area of the largest rectangle in the histogram.",
    leetcodeQuestionId: 84,
  },

  // --- Binary Search ---
  {
    title: "Binary Search",
    difficulty: "EASY",
    topicTags: ["Array", "Binary Search"],
    patternTag: "binary-search-standard",
    summary: "Given an array of integers nums which is sorted in ascending order, and an integer target, write a function to search target in nums in O(log n) time.",
    leetcodeQuestionId: 704,
  },
  {
    title: "Search a 2D Matrix",
    difficulty: "MEDIUM",
    topicTags: ["Array", "Binary Search", "Matrix"],
    patternTag: "binary-search-flattened-matrix",
    summary: "You are given an m x n integer matrix matrix with properties: each row is sorted, and first integer of each row is greater than the last integer of previous row. Search target in O(log(m * n)).",
    leetcodeQuestionId: 74,
  },
  {
    title: "Koko Eating Bananas",
    difficulty: "MEDIUM",
    topicTags: ["Array", "Binary Search"],
    patternTag: "binary-search-on-answer",
    summary: "Koko loves to eat bananas. There are n piles of bananas. Return the minimum integer k such that she can eat all the bananas within h hours.",
    leetcodeQuestionId: 875,
  },
  {
    title: "Find Minimum in Rotated Sorted Array",
    difficulty: "MEDIUM",
    topicTags: ["Array", "Binary Search"],
    patternTag: "binary-search-inflection-point",
    summary: "Given the sorted rotated array nums of unique elements, return the minimum element of this array in O(log n) time.",
    leetcodeQuestionId: 153,
  },
  {
    title: "Search in Rotated Sorted Array",
    difficulty: "MEDIUM",
    topicTags: ["Array", "Binary Search"],
    patternTag: "binary-search-half-sorted",
    summary: "Given the array nums after the possible rotation and an integer target, return the index of target if it is in nums, or -1 if it is not in nums.",
    leetcodeQuestionId: 33,
  },

  // --- Linked List ---
  {
    title: "Reverse Linked List",
    difficulty: "EASY",
    topicTags: ["Linked List"],
    patternTag: "in-place-pointer-reversal",
    summary: "Given the head of a singly linked list, reverse the list, and return the reversed list.",
    leetcodeQuestionId: 206,
  },
  {
    title: "Merge Two Sorted Lists",
    difficulty: "EASY",
    topicTags: ["Linked List", "Recursion"],
    patternTag: "two-pointers-linked-list",
    summary: "You are given the heads of two sorted linked lists list1 and list2. Merge the two lists into one sorted list and return its head.",
    leetcodeQuestionId: 21,
  },
  {
    title: "Reorder List",
    difficulty: "MEDIUM",
    topicTags: ["Linked List", "Two Pointers", "Stack"],
    patternTag: "fast-slow-pointers-and-reverse",
    summary: "You are given the head of a singly linked-list. Reorder the list to be on the form: L0 → Ln → L1 → Ln - 1 → L2 → Ln - 2 → …",
    leetcodeQuestionId: 143,
  },
  {
    title: "Remove Nth Node From End of List",
    difficulty: "MEDIUM",
    topicTags: ["Linked List", "Two Pointers"],
    patternTag: "two-pointers-fixed-gap",
    summary: "Given the head of a linked list, remove the nth node from the end of the list and return its head in one pass.",
    leetcodeQuestionId: 19,
  },
  {
    title: "LRU Cache",
    difficulty: "MEDIUM",
    topicTags: ["Hash Table", "Linked List", "Design", "Doubly-Linked List"],
    patternTag: "hash-map-doubly-linked-list",
    summary: "Design a data structure that follows the constraints of a Least Recently Used (LRU) cache with O(1) get and put operations.",
    leetcodeQuestionId: 146,
  },

  // --- Trees ---
  {
    title: "Invert Binary Tree",
    difficulty: "EASY",
    topicTags: ["Tree", "Depth-First Search", "Breadth-First Search", "Binary Tree"],
    patternTag: "dfs-recursive-swap",
    summary: "Given the root of a binary tree, invert the tree, and return its root.",
    leetcodeQuestionId: 226,
  },
  {
    title: "Maximum Depth of Binary Tree",
    difficulty: "EASY",
    topicTags: ["Tree", "Depth-First Search", "Breadth-First Search", "Binary Tree"],
    patternTag: "dfs-tree-depth",
    summary: "Given the root of a binary tree, return its maximum depth.",
    leetcodeQuestionId: 104,
  },
  {
    title: "Diameter of Binary Tree",
    difficulty: "EASY",
    topicTags: ["Tree", "Depth-First Search", "Binary Tree"],
    patternTag: "dfs-bottom-up-aggregation",
    summary: "Given the root of a binary tree, return the length of the diameter of the tree (longest path between any two nodes).",
    leetcodeQuestionId: 543,
  },
  {
    title: "Balanced Binary Tree",
    difficulty: "EASY",
    topicTags: ["Tree", "Depth-First Search", "Binary Tree"],
    patternTag: "dfs-height-balance",
    summary: "Given a binary tree, determine if it is height-balanced (depth of two subtrees of every node never differs by more than one).",
    leetcodeQuestionId: 110,
  },
  {
    title: "Same Tree",
    difficulty: "EASY",
    topicTags: ["Tree", "Depth-First Search", "Breadth-First Search", "Binary Tree"],
    patternTag: "dfs-parallel-tree-traversal",
    summary: "Given the roots of two binary trees p and q, write a function to check if they are the same or not.",
    leetcodeQuestionId: 100,
  },
  {
    title: "Subtree of Another Tree",
    difficulty: "EASY",
    topicTags: ["Tree", "Depth-First Search", "Binary Tree"],
    patternTag: "dfs-subtree-check",
    summary: "Given the roots of two binary trees root and subRoot, return true if there is a subtree of root with the same structure and node values of subRoot.",
    leetcodeQuestionId: 572,
  },
  {
    title: "Lowest Common Ancestor of a Binary Search Tree",
    difficulty: "MEDIUM",
    topicTags: ["Tree", "Depth-First Search", "Binary Search Tree", "Binary Tree"],
    patternTag: "bst-split-property",
    summary: "Given a binary search tree (BST), find the lowest common ancestor (LCA) node of two given nodes in the BST.",
    leetcodeQuestionId: 235,
  },
  {
    title: "Binary Tree Level Order Traversal",
    difficulty: "MEDIUM",
    topicTags: ["Tree", "Breadth-First Search", "Binary Tree"],
    patternTag: "bfs-level-by-level",
    summary: "Given the root of a binary tree, return the level order traversal of its nodes' values (i.e., from left to right, level by level).",
    leetcodeQuestionId: 102,
  },
  {
    title: "Validate Binary Search Tree",
    difficulty: "MEDIUM",
    topicTags: ["Tree", "Depth-First Search", "Binary Search Tree", "Binary Tree"],
    patternTag: "dfs-range-bounds",
    summary: "Given the root of a binary tree, determine if it is a valid binary search tree (BST).",
    leetcodeQuestionId: 98,
  },
  {
    title: "Kth Smallest Element in a BST",
    difficulty: "MEDIUM",
    topicTags: ["Tree", "Depth-First Search", "Binary Search Tree", "Binary Tree"],
    patternTag: "inorder-traversal-sorted-property",
    summary: "Given the root of a binary search tree, and an integer k, return the kth smallest value (1-indexed) of all the values of the nodes in the tree.",
    leetcodeQuestionId: 230,
  },

  // --- Heap / Priority Queue ---
  {
    title: "Kth Largest Element in a Stream",
    difficulty: "EASY",
    topicTags: ["Tree", "Design", "Heap (Priority Queue)", "Binary Search Tree"],
    patternTag: "min-heap-top-k",
    summary: "Design a class to find the kth largest element in a stream. Note that it is the kth largest element in the sorted order, not the kth distinct element.",
    leetcodeQuestionId: 703,
  },
  {
    title: "Last Stone Weight",
    difficulty: "EASY",
    topicTags: ["Array", "Heap (Priority Queue)"],
    patternTag: "max-heap-simulation",
    summary: "You are given an array of integers stones where stones[i] is the weight of the ith stone. Smash two heaviest stones until one or none remains.",
    leetcodeQuestionId: 1046,
  },
  {
    title: "K Closest Points to Origin",
    difficulty: "MEDIUM",
    topicTags: ["Array", "Math", "Divide and Conquer", "Geometry", "Sorting", "Heap (Priority Queue)"],
    patternTag: "max-heap-distance-tracking",
    summary: "Given an array of points where points[i] = [xi, yi] represents a point on the X-Y plane and an integer k, return the k closest points to the origin (0, 0).",
    leetcodeQuestionId: 973,
  },
  {
    title: "Kth Largest Element in an Array",
    difficulty: "MEDIUM",
    topicTags: ["Array", "Divide and Conquer", "Sorting", "Heap (Priority Queue)", "Quickselect"],
    patternTag: "min-heap-or-quickselect",
    summary: "Given an integer array nums and an integer k, return the kth largest element in the array.",
    leetcodeQuestionId: 215,
  },
  {
    title: "Find Median from Data Stream",
    difficulty: "HARD",
    topicTags: ["Two Pointers", "Design", "Sorting", "Heap (Priority Queue)", "Data Stream"],
    patternTag: "two-heaps-balancing",
    summary: "The median is the middle value in an ordered integer list. Design a data structure that supports adding numbers from a stream and finding the median.",
    leetcodeQuestionId: 295,
  },

  // --- Backtracking ---
  {
    title: "Subsets",
    difficulty: "MEDIUM",
    topicTags: ["Array", "Backtracking", "Bit Manipulation"],
    patternTag: "backtracking-include-exclude",
    summary: "Given an integer array nums of unique elements, return all possible subsets (the power set). The solution set must not contain duplicate subsets.",
    leetcodeQuestionId: 78,
  },
  {
    title: "Combination Sum",
    difficulty: "MEDIUM",
    topicTags: ["Array", "Backtracking"],
    patternTag: "backtracking-with-repetition",
    summary: "Given an array of distinct integers candidates and a target integer target, return a list of all unique combinations of candidates where the chosen numbers sum to target.",
    leetcodeQuestionId: 39,
  },
  {
    title: "Permutations",
    difficulty: "MEDIUM",
    topicTags: ["Array", "Backtracking"],
    patternTag: "backtracking-state-permutations",
    summary: "Given an array nums of distinct integers, return all the possible permutations in any order.",
    leetcodeQuestionId: 46,
  },
  {
    title: "Word Search",
    difficulty: "MEDIUM",
    topicTags: ["Array", "String", "Backtracking", "Matrix"],
    patternTag: "backtracking-grid-dfs",
    summary: "Given an m x n grid of characters board and a string word, return true if word exists in the grid (adjacent cells horizontally or vertically).",
    leetcodeQuestionId: 79,
  },

  // --- Graphs ---
  {
    title: "Number of Islands",
    difficulty: "MEDIUM",
    topicTags: ["Array", "Depth-First Search", "Breadth-First Search", "Union Find", "Matrix"],
    patternTag: "grid-dfs-connected-components",
    summary: "Given an m x n 2D binary grid grid which represents a map of '1's (land) and '0's (water), return the number of islands.",
    leetcodeQuestionId: 200,
  },
  {
    title: "Clone Graph",
    difficulty: "MEDIUM",
    topicTags: ["Hash Table", "Depth-First Search", "Breadth-First Search", "Graph"],
    patternTag: "graph-dfs-hash-map-cloning",
    summary: "Given a reference of a node in a connected undirected graph, return a deep copy (clone) of the graph.",
    leetcodeQuestionId: 133,
  },
  {
    title: "Pacific Atlantic Water Flow",
    difficulty: "MEDIUM",
    topicTags: ["Array", "Depth-First Search", "Breadth-First Search", "Matrix"],
    patternTag: "multi-source-reverse-dfs",
    summary: "Given an m x n matrix of non-negative integers heights, return a list of grid coordinates where rain water can flow to both Pacific and Atlantic oceans.",
    leetcodeQuestionId: 417,
  },
  {
    title: "Course Schedule",
    difficulty: "MEDIUM",
    topicTags: ["Depth-First Search", "Breadth-First Search", "Graph", "Topological Sort"],
    patternTag: "topological-sort-kahn-cycle-detection",
    summary: "There are a total of numCourses courses you have to take, labeled from 0 to numCourses - 1. You are given prerequisites. Return true if you can finish all courses.",
    leetcodeQuestionId: 207,
  },
  {
    title: "Number of Connected Components in an Undirected Graph",
    difficulty: "MEDIUM",
    topicTags: ["Depth-First Search", "Breadth-First Search", "Union Find", "Graph"],
    patternTag: "union-find-or-dfs-components",
    summary: "Given n nodes labeled from 0 to n - 1 and a list of undirected edges, write a function to find the number of connected components in the graph.",
    leetcodeQuestionId: 323,
  },

  // --- 1-D Dynamic Programming ---
  {
    title: "Climbing Stairs",
    difficulty: "EASY",
    topicTags: ["Math", "Dynamic Programming", "Memoization"],
    patternTag: "dp-fibonacci-linear",
    summary: "You are climbing a staircase. It takes n steps to reach the top. Each time you can either climb 1 or 2 steps. In how many distinct ways can you climb to the top?",
    leetcodeQuestionId: 70,
  },
  {
    title: "Min Cost Climbing Stairs",
    difficulty: "EASY",
    topicTags: ["Array", "Dynamic Programming"],
    patternTag: "dp-running-minimum",
    summary: "You are given an integer array cost where cost[i] is the cost of ith step on a staircase. Return the minimum cost to reach the top of the floor.",
    leetcodeQuestionId: 746,
  },
  {
    title: "House Robber",
    difficulty: "MEDIUM",
    topicTags: ["Array", "Dynamic Programming"],
    patternTag: "dp-subsequences-decision",
    summary: "Given an integer array nums representing the amount of money of each house, return the maximum amount of money you can rob tonight without alerting adjacent houses.",
    leetcodeQuestionId: 198,
  },
  {
    title: "House Robber II",
    difficulty: "MEDIUM",
    topicTags: ["Array", "Dynamic Programming"],
    patternTag: "dp-circular-boundary-conditions",
    summary: "All houses at this place are arranged in a circle. Return the maximum amount of money you can rob tonight without alerting adjacent houses.",
    leetcodeQuestionId: 213,
  },
  {
    title: "Coin Change",
    difficulty: "MEDIUM",
    topicTags: ["Array", "Dynamic Programming", "Breadth-First Search"],
    patternTag: "dp-unbounded-knapsack",
    summary: "Given an integer array coins representing coins of different denominations and an integer amount, return the fewest number of coins that you need to make up that amount.",
    leetcodeQuestionId: 322,
  },
  {
    title: "Maximum Product Subarray",
    difficulty: "MEDIUM",
    topicTags: ["Array", "Dynamic Programming"],
    patternTag: "dp-tracking-min-max-signs",
    summary: "Given an integer array nums, find a subarray that has the largest product, and return the product.",
    leetcodeQuestionId: 152,
  },
  {
    title: "Longest Increasing Subsequence",
    difficulty: "MEDIUM",
    topicTags: ["Array", "Binary Search", "Dynamic Programming"],
    patternTag: "dp-lis-patience-sorting",
    summary: "Given an integer array nums, return the length of the longest strictly increasing subsequence in O(n log n) or O(n^2).",
    leetcodeQuestionId: 300,
  },

  // --- 2-D Dynamic Programming & Intervals ---
  {
    title: "Unique Paths",
    difficulty: "MEDIUM",
    topicTags: ["Math", "Dynamic Programming", "Combinatorics"],
    patternTag: "dp-grid-transitions",
    summary: "There is a robot on an m x n grid. The robot can only move down or right. Return the number of possible unique paths to reach the bottom-right corner.",
    leetcodeQuestionId: 62,
  },
  {
    title: "Longest Common Subsequence",
    difficulty: "MEDIUM",
    topicTags: ["String", "Dynamic Programming"],
    patternTag: "dp-two-string-matching",
    summary: "Given two strings text1 and text2, return the length of their longest common subsequence. If there is no common subsequence, return 0.",
    leetcodeQuestionId: 1143,
  },
  {
    title: "Insert Interval",
    difficulty: "MEDIUM",
    topicTags: ["Array"],
    patternTag: "intervals-linear-merge",
    summary: "You are given an array of non-overlapping intervals intervals where intervals[i] = [starti, endi] and newInterval. Insert newInterval and merge overlapping ones.",
    leetcodeQuestionId: 57,
  },
  {
    title: "Merge Intervals",
    difficulty: "MEDIUM",
    topicTags: ["Array", "Sorting"],
    patternTag: "intervals-sort-and-merge",
    summary: "Given an array of intervals where intervals[i] = [starti, endi], merge all overlapping intervals, and return an array of the non-overlapping intervals.",
    leetcodeQuestionId: 56,
  },
  {
    title: "Non-overlapping Intervals",
    difficulty: "MEDIUM",
    topicTags: ["Array", "Dynamic Programming", "Greedy", "Sorting"],
    patternTag: "intervals-greedy-earliest-end",
    summary: "Given an array of intervals intervals where intervals[i] = [starti, endi], return the minimum number of intervals you need to remove to make the rest non-overlapping.",
    leetcodeQuestionId: 435,
  },
];

export const CURATED_CATALOG_PROBLEMS: CatalogProblemItem[] = RAW_CURATED_PROBLEMS.map(
  (p) => ({
    ...p,
    url: p.url ?? getLeetCodeProblemUrl(p.title),
  })
);
