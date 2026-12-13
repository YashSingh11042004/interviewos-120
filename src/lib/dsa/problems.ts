export type Difficulty = "Easy" | "Medium" | "Hard";

export const PATTERNS = [
  "Arrays & Hashing",
  "Two Pointers",
  "Sliding Window",
  "Binary Search",
  "Prefix Sum",
  "Linked List",
  "Stack & Queue",
  "Trees & BST",
  "Heap",
  "Intervals",
  "Greedy",
  "Backtracking",
  "Graphs",
  "Topological Sort",
  "Dynamic Programming",
  "Tries",
  "Union-Find",
] as const;
export type Pattern = (typeof PATTERNS)[number];

export interface DsaProblem {
  id: string; // LeetCode slug
  num: number; // LeetCode number
  title: string;
  source: string;
  difficulty: Difficulty;
  pattern: Pattern;
  constraints: string;
  example: string;
  hint1: string;
  hint2: string;
  approach: string;
  python: string;
  time: string;
  space: string;
  mistakes: string;
  followUp: string;
}

type Row = [
  num: number, title: string, slug: string, diff: "E" | "M" | "H", pattern: Pattern,
  constraints: string, example: string, hint1: string, hint2: string,
  approach: string, python: string, time: string, space: string, mistakes: string, followUp: string,
];

const D = { E: "Easy", M: "Medium", H: "Hard" } as const;

const rows: Row[] = [
  // ---------- Arrays & Hashing ----------
  [1, "Two Sum", "two-sum", "E", "Arrays & Hashing",
    "2 <= n <= 10^4; exactly one solution; cannot reuse an element.",
    "nums=[2,7,11,15], target=9 -> [0,1]",
    "For each number, which other number would complete the target?",
    "Can you look up that complement in O(1) as you scan?",
    "One pass with a hash map value->index. For each x check if target-x is already in the map; otherwise store x.",
    `def twoSum(nums, target):
    seen = {}
    for i, x in enumerate(nums):
        if target - x in seen:
            return [seen[target - x], i]
        seen[x] = i`,
    "O(n)", "O(n)", "Using the same element twice; inserting before checking (breaks duplicates like [3,3]).", "What if the array is sorted, or you need all pairs / O(1) space?"],
  [217, "Contains Duplicate", "contains-duplicate", "E", "Arrays & Hashing",
    "1 <= n <= 10^5.", "[1,2,3,1] -> true",
    "What data structure answers 'have I seen this?' fast?", "Compare set size to list length.",
    "Put elements in a set; a repeat means duplicate. Early exit on first repeat.",
    `def containsDuplicate(nums):
    return len(set(nums)) != len(nums)`,
    "O(n)", "O(n)", "Sorting when a set is simpler; forgetting the empty case.", "Do it in O(1) extra space (sort in place, O(n log n))."],
  [242, "Valid Anagram", "valid-anagram", "E", "Arrays & Hashing",
    "1 <= len <= 5*10^4, lowercase letters.", "s='anagram', t='nagaram' -> true",
    "Anagrams have identical character counts.", "Different lengths can never match.",
    "Count characters of s and t and compare; Counter equality works.",
    `from collections import Counter
def isAnagram(s, t):
    return len(s) == len(t) and Counter(s) == Counter(t)`,
    "O(n)", "O(1) (26 letters)", "Not checking length first; sorting is O(n log n) but fine.", "Unicode input? Use a hash map not a 26-array."],
  [49, "Group Anagrams", "group-anagrams", "M", "Arrays & Hashing",
    "1 <= n <= 10^4, word length <= 100.", "['eat','tea','tan','ate','nat','bat'] -> [['eat','tea','ate'],['tan','nat'],['bat']]",
    "What key is the same for all anagrams of a word?", "Sorted word, or a 26-count tuple.",
    "Bucket words in a dict keyed by their sorted letters (or count tuple).",
    `from collections import defaultdict
def groupAnagrams(strs):
    g = defaultdict(list)
    for s in strs:
        g[tuple(sorted(s))].append(s)
    return list(g.values())`,
    "O(n * k log k)", "O(n * k)", "Using a list (unhashable) as dict key.", "Make it O(n*k) with count-tuple keys."],
  [347, "Top K Frequent Elements", "top-k-frequent-elements", "M", "Arrays & Hashing",
    "1 <= k <= number of unique elements; answer unique.", "nums=[1,1,1,2,2,3], k=2 -> [1,2]",
    "First count frequencies.", "Frequencies are bounded by n: bucket by frequency.",
    "Count with a hash map, then bucket sort: index = frequency, walk buckets from highest down collecting k items.",
    `from collections import Counter
def topKFrequent(nums, k):
    cnt = Counter(nums)
    buckets = [[] for _ in range(len(nums) + 1)]
    for x, c in cnt.items():
        buckets[c].append(x)
    res = []
    for b in reversed(buckets):
        for x in b:
            res.append(x)
            if len(res) == k:
                return res`,
    "O(n)", "O(n)", "Sorting everything (O(n log n)) when asked to beat it.", "Stream of numbers: maintain a min-heap of size k."],
  [238, "Product of Array Except Self", "product-of-array-except-self", "M", "Arrays & Hashing",
    "2 <= n <= 10^5; no division; O(n).", "[1,2,3,4] -> [24,12,8,6]",
    "Answer[i] = product of everything left of i times everything right of i.", "Build prefix products in the output, then multiply a running suffix.",
    "Pass 1 stores prefix product in res; pass 2 right-to-left multiplies by a running suffix.",
    `def productExceptSelf(nums):
    n = len(nums)
    res = [1] * n
    p = 1
    for i in range(n):
        res[i] = p
        p *= nums[i]
    s = 1
    for i in range(n - 1, -1, -1):
        res[i] *= s
        s *= nums[i]
    return res`,
    "O(n)", "O(1) extra", "Using division (fails with zeros); off-by-one in prefix.", "How do zeros change the division-based solution?"],
  [36, "Valid Sudoku", "valid-sudoku", "M", "Arrays & Hashing",
    "9x9 board, '.' is empty.", "A standard valid partial board -> true",
    "Track seen digits per row, column and 3x3 box.", "Box index = (r//3, c//3).",
    "Single pass with sets for rows, cols, boxes; a repeated digit means invalid.",
    `def isValidSudoku(board):
    rows, cols, boxes = [set() for _ in range(9)], [set() for _ in range(9)], {}
    for r in range(9):
        for c in range(9):
            v = board[r][c]
            if v == '.':
                continue
            b = boxes.setdefault((r // 3, c // 3), set())
            if v in rows[r] or v in cols[c] or v in b:
                return False
            rows[r].add(v); cols[c].add(v); b.add(v)
    return True`,
    "O(81)=O(1)", "O(1)", "Wrong box indexing; validating solvability (not required).", "Now solve the Sudoku (backtracking)."],
  [128, "Longest Consecutive Sequence", "longest-consecutive-sequence", "M", "Arrays & Hashing",
    "0 <= n <= 10^5; must be O(n).", "[100,4,200,1,3,2] -> 4",
    "Sorting is O(n log n); what can a set give you?", "Only start counting from numbers with no x-1 in the set.",
    "Put all in a set. For each x where x-1 is absent, extend x+1, x+2... and track the max length. Each element is visited O(1) times amortized.",
    `def longestConsecutive(nums):
    s, best = set(nums), 0
    for x in s:
        if x - 1 not in s:
            y = x
            while y + 1 in s:
                y += 1
            best = max(best, y - x + 1)
    return best`,
    "O(n)", "O(n)", "Starting a scan from every element (O(n^2)); counting duplicates twice.", "Solve with union-find."],
  [169, "Majority Element", "majority-element", "E", "Arrays & Hashing",
    "Majority appears more than n/2 times, always exists.", "[2,2,1,1,1,2,2] -> 2",
    "A majority element outlasts all others in pairwise cancellation.", "Keep a candidate and a counter.",
    "Boyer-Moore voting: if count is 0 take current as candidate; +1 if equal else -1.",
    `def majorityElement(nums):
    cand, cnt = None, 0
    for x in nums:
        if cnt == 0:
            cand = x
        cnt += 1 if x == cand else -1
    return cand`,
    "O(n)", "O(1)", "Forgetting it relies on majority being guaranteed.", "Find all elements appearing more than n/3 times."],
  [75, "Sort Colors", "sort-colors", "M", "Arrays & Hashing",
    "Values 0,1,2; in place; one pass ideal.", "[2,0,2,1,1,0] -> [0,0,1,1,2,2]",
    "Three regions: 0s, 1s, 2s. Keep boundaries.", "Dutch national flag with low, mid, high pointers.",
    "low/mid/high pointers: swap 0 to the front, 2 to the back; do not advance mid after swapping with high.",
    `def sortColors(nums):
    lo, mid, hi = 0, 0, len(nums) - 1
    while mid <= hi:
        if nums[mid] == 0:
            nums[lo], nums[mid] = nums[mid], nums[lo]
            lo += 1; mid += 1
        elif nums[mid] == 1:
            mid += 1
        else:
            nums[mid], nums[hi] = nums[hi], nums[mid]
            hi -= 1`,
    "O(n)", "O(1)", "Advancing mid after swapping with hi.", "Generalize to k colors."],

  // ---------- Two Pointers ----------
  [125, "Valid Palindrome", "valid-palindrome", "E", "Two Pointers",
    "Ignore non-alphanumerics and case.", "'A man, a plan, a canal: Panama' -> true",
    "Compare from both ends moving inward.", "Skip characters that are not alphanumeric.",
    "Two pointers; advance past non-alphanumerics; compare lowercased characters.",
    `def isPalindrome(s):
    i, j = 0, len(s) - 1
    while i < j:
        while i < j and not s[i].isalnum(): i += 1
        while i < j and not s[j].isalnum(): j -= 1
        if s[i].lower() != s[j].lower():
            return False
        i += 1; j -= 1
    return True`,
    "O(n)", "O(1)", "Forgetting i<j in the inner skip loops.", "Allow deleting at most one character (LC 680)."],
  [167, "Two Sum II - Input Array Is Sorted", "two-sum-ii-input-array-is-sorted", "M", "Two Pointers",
    "Sorted ascending; 1-indexed answer; O(1) space.", "[2,7,11,15], 9 -> [1,2]",
    "Sorted order tells you which pointer to move.", "Sum too big: move right pointer left.",
    "Left and right pointers; compare sum with target and move the appropriate pointer.",
    `def twoSum(numbers, target):
    l, r = 0, len(numbers) - 1
    while l < r:
        s = numbers[l] + numbers[r]
        if s == target:
            return [l + 1, r + 1]
        if s < target: l += 1
        else: r -= 1`,
    "O(n)", "O(1)", "Returning 0-indexed answer.", "Three-sum variant."],
  [15, "3Sum", "3sum", "M", "Two Pointers",
    "3 <= n <= 3000; no duplicate triplets.", "[-1,0,1,2,-1,-4] -> [[-1,-1,2],[-1,0,1]]",
    "Sort, then fix one element and solve two-sum on the rest.", "Skip duplicate values for the fixed element and after finding a match.",
    "Sort; for each i (skipping duplicates) run two pointers on i+1..n-1.",
    `def threeSum(nums):
    nums.sort()
    res = []
    for i, a in enumerate(nums):
        if a > 0: break
        if i and a == nums[i - 1]: continue
        l, r = i + 1, len(nums) - 1
        while l < r:
            s = a + nums[l] + nums[r]
            if s < 0: l += 1
            elif s > 0: r -= 1
            else:
                res.append([a, nums[l], nums[r]])
                l += 1
                while l < r and nums[l] == nums[l - 1]: l += 1
    return res`,
    "O(n^2)", "O(1) extra (ignoring sort)", "Duplicate triplets in output; not skipping dupes.", "4Sum; 3Sum closest."],
  [11, "Container With Most Water", "container-with-most-water", "M", "Two Pointers",
    "2 <= n <= 10^5.", "[1,8,6,2,5,4,8,3,7] -> 49",
    "Area = width * min height.", "Move the pointer at the shorter line; the other move can only reduce area.",
    "Start at both ends; compute area; move the shorter side inward.",
    `def maxArea(height):
    l, r, best = 0, len(height) - 1, 0
    while l < r:
        best = max(best, (r - l) * min(height[l], height[r]))
        if height[l] < height[r]: l += 1
        else: r -= 1
    return best`,
    "O(n)", "O(1)", "Moving the taller pointer.", "Prove why discarding the shorter line is safe."],
  [42, "Trapping Rain Water", "trapping-rain-water", "H", "Two Pointers",
    "n <= 2*10^4.", "[0,1,0,2,1,0,1,3,2,1,2,1] -> 6",
    "Water above a bar = min(maxLeft, maxRight) - height.", "Track maxLeft and maxRight with two pointers; process the smaller side.",
    "Two pointers with running maxes: handle the side whose max is smaller, since that side's water is bounded by its own max.",
    `def trap(height):
    l, r = 0, len(height) - 1
    lm, rm, res = 0, 0, 0
    while l < r:
        if height[l] < height[r]:
            lm = max(lm, height[l]); res += lm - height[l]; l += 1
        else:
            rm = max(rm, height[r]); res += rm - height[r]; r -= 1
    return res`,
    "O(n)", "O(1)", "Using global max incorrectly; adding negative water.", "Do it with a monotonic stack."],
  [283, "Move Zeroes", "move-zeroes", "E", "Two Pointers",
    "In place; keep relative order of non-zeros.", "[0,1,0,3,12] -> [1,3,12,0,0]",
    "Maintain a write index for the next non-zero.", "Swap rather than overwrite to cut writes.",
    "Slow/fast pointers: swap non-zero elements forward.",
    `def moveZeroes(nums):
    w = 0
    for r in range(len(nums)):
        if nums[r] != 0:
            nums[w], nums[r] = nums[r], nums[w]
            w += 1`,
    "O(n)", "O(1)", "Allocating a new array when in-place is required.", "Minimize the number of writes."],
  [26, "Remove Duplicates from Sorted Array", "remove-duplicates-from-sorted-array", "E", "Two Pointers",
    "Sorted; in place; return new length.", "[1,1,2] -> 2, nums=[1,2,_]",
    "Compare each element with the last kept one.", "Write index starts at 1.",
    "Keep a write pointer; copy nums[r] when it differs from nums[w-1].",
    `def removeDuplicates(nums):
    w = 1
    for r in range(1, len(nums)):
        if nums[r] != nums[w - 1]:
            nums[w] = nums[r]; w += 1
    return w`,
    "O(n)", "O(1)", "Empty array; comparing with nums[r-1] after overwrites.", "Allow at most two copies (LC 80)."],

  // ---------- Sliding Window ----------
  [121, "Best Time to Buy and Sell Stock", "best-time-to-buy-and-sell-stock", "E", "Sliding Window",
    "1 <= n <= 10^5.", "[7,1,5,3,6,4] -> 5",
    "At each day, the best sale uses the cheapest earlier price.", "Track min so far.",
    "One pass: update min price, and best profit = max(best, price - min).",
    `def maxProfit(prices):
    lo, best = float('inf'), 0
    for p in prices:
        lo = min(lo, p)
        best = max(best, p - lo)
    return best`,
    "O(n)", "O(1)", "Selling before buying; returning negative profit.", "Unlimited transactions; with cooldown; with fee."],
  [3, "Longest Substring Without Repeating Characters", "longest-substring-without-repeating-characters", "M", "Sliding Window",
    "0 <= len <= 5*10^4.", "'abcabcbb' -> 3",
    "Maintain a window with all distinct characters.", "On a repeat, move left past the previous occurrence.",
    "Map char->last index; if seen inside window, set left = last+1. Track max window length.",
    `def lengthOfLongestSubstring(s):
    last, l, best = {}, 0, 0
    for r, ch in enumerate(s):
        if ch in last and last[ch] >= l:
            l = last[ch] + 1
        last[ch] = r
        best = max(best, r - l + 1)
    return best`,
    "O(n)", "O(min(n, alphabet))", "Moving left backwards; not checking last >= l.", "At most k distinct characters."],
  [424, "Longest Repeating Character Replacement", "longest-repeating-character-replacement", "M", "Sliding Window",
    "Uppercase letters; 0 <= k <= len.", "s='AABABBA', k=1 -> 4",
    "Window is valid if length - maxFreq <= k.", "You never need to shrink maxFreq when the window shrinks.",
    "Expand right, track counts and max frequency; if window - maxf > k shift left by one.",
    `def characterReplacement(s, k):
    cnt, l, maxf, best = {}, 0, 0, 0
    for r, ch in enumerate(s):
        cnt[ch] = cnt.get(ch, 0) + 1
        maxf = max(maxf, cnt[ch])
        while r - l + 1 - maxf > k:
            cnt[s[l]] -= 1; l += 1
        best = max(best, r - l + 1)
    return best`,
    "O(n)", "O(26)", "Recomputing max each step (still fine but slower).", "Why is a stale maxf OK?"],
  [567, "Permutation in String", "permutation-in-string", "M", "Sliding Window",
    "Lowercase letters.", "s1='ab', s2='eidbaooo' -> true",
    "A permutation matches character counts of a fixed-size window.", "Slide a window of len(s1) and update counts incrementally.",
    "Compare Counter of s1 with a rolling Counter of the window of the same size.",
    `from collections import Counter
def checkInclusion(s1, s2):
    n = len(s1)
    need, win = Counter(s1), Counter(s2[:n])
    if need == win: return True
    for i in range(n, len(s2)):
        win[s2[i]] += 1
        win[s2[i - n]] -= 1
        if win[s2[i - n]] == 0: del win[s2[i - n]]
        if win == need: return True
    return False`,
    "O(n * 26)", "O(26)", "Leaving zero counts in the dict so equality fails.", "Return all start indices (LC 438)."],
  [76, "Minimum Window Substring", "minimum-window-substring", "H", "Sliding Window",
    "Window must contain all chars of t with multiplicity.", "s='ADOBECODEBANC', t='ABC' -> 'BANC'",
    "Count how many required characters are currently satisfied.", "Expand until valid, then shrink from the left while still valid.",
    "Two pointers with a need-count and a 'formed' counter; record the smallest valid window while shrinking.",
    `from collections import Counter
def minWindow(s, t):
    need, have, formed, req = Counter(t), {}, 0, len(set(t))
    best, l = (float('inf'), 0, 0), 0
    for r, ch in enumerate(s):
        have[ch] = have.get(ch, 0) + 1
        if ch in need and have[ch] == need[ch]: formed += 1
        while formed == req:
            if r - l + 1 < best[0]: best = (r - l + 1, l, r)
            have[s[l]] -= 1
            if s[l] in need and have[s[l]] < need[s[l]]: formed -= 1
            l += 1
    return "" if best[0] == float('inf') else s[best[1]:best[2] + 1]`,
    "O(n + m)", "O(m)", "Ignoring multiplicity of t; not shrinking enough.", "Return all minimum windows."],
  [239, "Sliding Window Maximum", "sliding-window-maximum", "H", "Sliding Window",
    "n <= 10^5; 1 <= k <= n.", "[1,3,-1,-3,5,3,6,7], k=3 -> [3,3,5,5,6,7]",
    "A heap works but lazy deletion is messy.", "Keep a deque of indices with decreasing values.",
    "Monotonic deque: pop smaller values from the back, pop front if out of window; front is the max.",
    `from collections import deque
def maxSlidingWindow(nums, k):
    dq, res = deque(), []
    for i, x in enumerate(nums):
        while dq and nums[dq[-1]] <= x: dq.pop()
        dq.append(i)
        if dq[0] <= i - k: dq.popleft()
        if i >= k - 1: res.append(nums[dq[0]])
    return res`,
    "O(n)", "O(k)", "Storing values rather than indices; wrong expiry check.", "Sliding window minimum / median."],
  [643, "Maximum Average Subarray I", "maximum-average-subarray-i", "E", "Sliding Window",
    "Fixed length k.", "[1,12,-5,-6,50,3], k=4 -> 12.75",
    "Fixed window: maintain the running sum.", "Add the entering element, subtract the leaving one.",
    "Compute initial sum of k, then slide and track the max sum; divide by k at the end.",
    `def findMaxAverage(nums, k):
    s = sum(nums[:k]); best = s
    for i in range(k, len(nums)):
        s += nums[i] - nums[i - k]
        best = max(best, s)
    return best / k`,
    "O(n)", "O(1)", "Recomputing the sum each window.", "Subarrays of length at least k."],

  // ---------- Binary Search ----------
  [704, "Binary Search", "binary-search", "E", "Binary Search",
    "Sorted ascending distinct ints.", "[-1,0,3,5,9,12], 9 -> 4",
    "Maintain lo and hi bounds.", "Use mid = lo + (hi-lo)//2.",
    "Classic loop while lo <= hi, shrinking by comparing mid with target.",
    `def search(nums, target):
    lo, hi = 0, len(nums) - 1
    while lo <= hi:
        m = (lo + hi) // 2
        if nums[m] == target: return m
        if nums[m] < target: lo = m + 1
        else: hi = m - 1
    return -1`,
    "O(log n)", "O(1)", "Infinite loops from lo=mid; off-by-one bounds.", "Find the first position >= target."],
  [74, "Search a 2D Matrix", "search-a-2d-matrix", "M", "Binary Search",
    "Rows sorted, each row starts after previous ends.", "target=3 in [[1,3,5,7],[10,11,16,20],[23,30,34,60]] -> true",
    "The matrix flattened is one sorted array.", "Map index to (i//cols, i%cols).",
    "Binary search over 0..m*n-1 using divmod for coordinates.",
    `def searchMatrix(matrix, target):
    m, n = len(matrix), len(matrix[0])
    lo, hi = 0, m * n - 1
    while lo <= hi:
        mid = (lo + hi) // 2
        v = matrix[mid // n][mid % n]
        if v == target: return True
        if v < target: lo = mid + 1
        else: hi = mid - 1
    return False`,
    "O(log(mn))", "O(1)", "Mixing up rows/cols in divmod.", "Matrix where only rows and columns are sorted (LC 240)."],
  [875, "Koko Eating Bananas", "koko-eating-bananas", "M", "Binary Search",
    "piles <= 10^4; h >= len(piles).", "piles=[3,6,7,11], h=8 -> 4",
    "Binary search on the answer (speed k).", "Hours needed is monotonic non-increasing in k.",
    "Search k in [1, max(piles)] for the smallest k with sum(ceil(p/k)) <= h.",
    `def minEatingSpeed(piles, h):
    lo, hi = 1, max(piles)
    while lo < hi:
        k = (lo + hi) // 2
        if sum((p + k - 1) // k for p in piles) <= h: hi = k
        else: lo = k + 1
    return lo`,
    "O(n log max)", "O(1)", "Using floor division instead of ceil.", "Same template: ship packages within D days (LC 1011)."],
  [153, "Find Minimum in Rotated Sorted Array", "find-minimum-in-rotated-sorted-array", "M", "Binary Search",
    "Distinct values; O(log n).", "[3,4,5,1,2] -> 1",
    "Compare mid to the right end.", "If nums[mid] > nums[hi] the minimum is right of mid.",
    "Binary search with lo<hi; shrink toward the unsorted half.",
    `def findMin(nums):
    lo, hi = 0, len(nums) - 1
    while lo < hi:
        m = (lo + hi) // 2
        if nums[m] > nums[hi]: lo = m + 1
        else: hi = m
    return nums[lo]`,
    "O(log n)", "O(1)", "Comparing with left end; hi=m-1 skipping the min.", "With duplicates (LC 154)."],
  [33, "Search in Rotated Sorted Array", "search-in-rotated-sorted-array", "M", "Binary Search",
    "Distinct values; O(log n).", "[4,5,6,7,0,1,2], 0 -> 4",
    "One half of any split is always sorted.", "Check whether target lies inside the sorted half.",
    "At mid, determine the sorted half; if target in its range go there, else go the other way.",
    `def search(nums, target):
    lo, hi = 0, len(nums) - 1
    while lo <= hi:
        m = (lo + hi) // 2
        if nums[m] == target: return m
        if nums[lo] <= nums[m]:
            if nums[lo] <= target < nums[m]: hi = m - 1
            else: lo = m + 1
        else:
            if nums[m] < target <= nums[hi]: lo = m + 1
            else: hi = m - 1
    return -1`,
    "O(log n)", "O(1)", "Strict vs non-strict inequalities at boundaries.", "Allow duplicates (LC 81)."],
  [981, "Time Based Key-Value Store", "time-based-key-value-store", "M", "Binary Search",
    "Timestamps strictly increasing per key in set calls.", "set('a','x',1); get('a',3) -> 'x'",
    "Per key store a list of (timestamp, value).", "get = find the last timestamp <= t.",
    "dict of lists; bisect_right on timestamps then take index-1.",
    `from collections import defaultdict
import bisect
class TimeMap:
    def __init__(self):
        self.d = defaultdict(list)
    def set(self, key, value, timestamp):
        self.d[key].append((timestamp, value))
    def get(self, key, timestamp):
        arr = self.d[key]
        i = bisect.bisect_right(arr, (timestamp, chr(127)))
        return arr[i - 1][1] if i else ""`,
    "set O(1), get O(log n)", "O(n)", "bisect on tuples without a sentinel for value.", "Support deletions."],
  [4, "Median of Two Sorted Arrays", "median-of-two-sorted-arrays", "H", "Binary Search",
    "O(log(m+n)).", "[1,3],[2] -> 2.0",
    "Binary search the partition of the smaller array.", "Left halves' max must be <= right halves' min.",
    "Partition A at i and B at j so left sizes total half; adjust i until maxLeftA<=minRightB and maxLeftB<=minRightA.",
    `def findMedianSortedArrays(A, B):
    if len(A) > len(B): A, B = B, A
    m, n = len(A), len(B)
    half = (m + n + 1) // 2
    lo, hi = 0, m
    inf = float('inf')
    while lo <= hi:
        i = (lo + hi) // 2
        j = half - i
        aL = A[i - 1] if i else -inf
        aR = A[i] if i < m else inf
        bL = B[j - 1] if j else -inf
        bR = B[j] if j < n else inf
        if aL <= bR and bL <= aR:
            if (m + n) % 2: return max(aL, bL)
            return (max(aL, bL) + min(aR, bR)) / 2
        if aL > bR: hi = i - 1
        else: lo = i + 1`,
    "O(log min(m,n))", "O(1)", "Not searching the smaller array; sentinel handling.", "Kth smallest of two sorted arrays."],
  [34, "Find First and Last Position of Element in Sorted Array", "find-first-and-last-position-of-element-in-sorted-array", "M", "Binary Search",
    "Sorted; O(log n).", "[5,7,7,8,8,10], 8 -> [3,4]",
    "Two binary searches: lower and upper bound.", "bisect_left and bisect_right - 1.",
    "Use lower bound for first index and upper bound for the last, validating the hit.",
    `import bisect
def searchRange(nums, target):
    l = bisect.bisect_left(nums, target)
    if l == len(nums) or nums[l] != target: return [-1, -1]
    return [l, bisect.bisect_right(nums, target) - 1]`,
    "O(log n)", "O(1)", "Not validating that the target exists.", "Count occurrences."],

  // ---------- Prefix Sum ----------
  [560, "Subarray Sum Equals K", "subarray-sum-equals-k", "M", "Prefix Sum",
    "Values may be negative; n <= 2*10^4.", "[1,1,1], k=2 -> 2",
    "Sliding window fails with negatives. Use prefix sums.", "count of previous prefixes equal to prefix - k.",
    "Hash map of prefix sum frequencies, seeded with {0:1}; add count[prefix-k] at each step.",
    `def subarraySum(nums, k):
    cnt, s, res = {0: 1}, 0, 0
    for x in nums:
        s += x
        res += cnt.get(s - k, 0)
        cnt[s] = cnt.get(s, 0) + 1
    return res`,
    "O(n)", "O(n)", "Forgetting to seed {0:1}; updating the map before querying.", "Return the longest such subarray."],
  [303, "Range Sum Query - Immutable", "range-sum-query-immutable", "E", "Prefix Sum",
    "Many queries on a fixed array.", "sumRange(0,2) on [-2,0,3,-5,2,-1] -> 1",
    "Precompute cumulative sums.", "sum(l..r) = P[r+1] - P[l].",
    "Build prefix array of length n+1 once; each query is O(1).",
    `class NumArray:
    def __init__(self, nums):
        self.p = [0]
        for x in nums: self.p.append(self.p[-1] + x)
    def sumRange(self, l, r):
        return self.p[r + 1] - self.p[l]`,
    "O(n) build, O(1) query", "O(n)", "Off-by-one with the leading zero.", "Updates allowed: Fenwick tree."],
  [523, "Continuous Subarray Sum", "continuous-subarray-sum", "M", "Prefix Sum",
    "Subarray length >= 2, sum multiple of k.", "[23,2,4,6,7], k=6 -> true",
    "Two equal prefix remainders mean a multiple-of-k subarray between.", "Store the earliest index of each remainder; need gap >= 2.",
    "Map remainder -> first index (seed 0:-1); if seen with index gap >= 2, return true.",
    `def checkSubarraySum(nums, k):
    first, s = {0: -1}, 0
    for i, x in enumerate(nums):
        s = (s + x) % k
        if s in first:
            if i - first[s] >= 2: return True
        else:
            first[s] = i
    return False`,
    "O(n)", "O(min(n,k))", "Overwriting the first index; allowing length 1.", "Count such subarrays."],
  [525, "Contiguous Array", "contiguous-array", "M", "Prefix Sum",
    "Binary array.", "[0,1,0] -> 2",
    "Treat 0 as -1.", "Equal prefix sums bracket a balanced subarray.",
    "Running balance; store first index of each balance and maximize distance.",
    `def findMaxLength(nums):
    first, bal, best = {0: -1}, 0, 0
    for i, x in enumerate(nums):
        bal += 1 if x else -1
        if bal in first: best = max(best, i - first[bal])
        else: first[bal] = i
    return best`,
    "O(n)", "O(n)", "Overwriting first occurrence.", "Three-valued variant."],
  [724, "Find Pivot Index", "find-pivot-index", "E", "Prefix Sum",
    "Return leftmost pivot.", "[1,7,3,6,5,6] -> 3",
    "left sum == total - left - nums[i].", "Keep a running left sum.",
    "Compute total; scan updating left sum and test left == total - left - x.",
    `def pivotIndex(nums):
    total, left = sum(nums), 0
    for i, x in enumerate(nums):
        if left == total - left - x: return i
        left += x
    return -1`,
    "O(n)", "O(1)", "Updating left before the check.", "2D version."],

  // ---------- Linked List ----------
  [206, "Reverse Linked List", "reverse-linked-list", "E", "Linked List",
    "0 <= n <= 5000.", "1->2->3 -> 3->2->1",
    "Re-point each node to the previous one.", "Save next before overwriting.",
    "Iterate with prev/cur, flipping cur.next.",
    `def reverseList(head):
    prev = None
    while head:
        head.next, prev, head = prev, head, head.next
    return prev`,
    "O(n)", "O(1)", "Losing the rest of the list by not saving next.", "Reverse recursively; reverse a sublist (LC 92)."],
  [21, "Merge Two Sorted Lists", "merge-two-sorted-lists", "E", "Linked List",
    "Both sorted.", "1->2->4, 1->3->4 -> 1->1->2->3->4->4",
    "A dummy head simplifies edge cases.", "Attach the smaller head each step.",
    "Dummy node, tail pointer, append the smaller node; attach the leftover list.",
    `def mergeTwoLists(a, b):
    d = t = ListNode()
    while a and b:
        if a.val <= b.val: t.next, a = a, a.next
        else: t.next, b = b, b.next
        t = t.next
    t.next = a or b
    return d.next`,
    "O(m+n)", "O(1)", "Forgetting the remaining tail.", "Merge k lists."],
  [141, "Linked List Cycle", "linked-list-cycle", "E", "Linked List",
    "O(1) memory.", "3->2->0->-4 cycle at 2 -> true",
    "Two pointers at different speeds.", "If there is a cycle the fast one laps the slow one.",
    "Floyd's: slow moves 1, fast moves 2; they meet iff a cycle exists.",
    `def hasCycle(head):
    s = f = head
    while f and f.next:
        s, f = s.next, f.next.next
        if s is f: return True
    return False`,
    "O(n)", "O(1)", "Not guarding f.next; comparing values not nodes.", "Find the cycle start (LC 142)."],
  [143, "Reorder List", "reorder-list", "M", "Linked List",
    "In place.", "1->2->3->4 -> 1->4->2->3",
    "Find the middle, reverse the second half.", "Then interleave the two halves.",
    "Slow/fast to find middle, reverse second half, merge alternately.",
    `def reorderList(head):
    s, f = head, head.next
    while f and f.next: s, f = s.next, f.next.next
    second, s.next, prev = s.next, None, None
    while second:
        second.next, prev, second = prev, second, second.next
    a, b = head, prev
    while b:
        a.next, b.next, a, b = b, a.next, a.next, b.next`,
    "O(n)", "O(1)", "Not cutting the first half; tuple-assignment ordering mistakes.", "Do it recursively."],
  [19, "Remove Nth Node From End of List", "remove-nth-node-from-end-of-list", "M", "Linked List",
    "1 <= n <= size.", "1->2->3->4->5, n=2 -> 1->2->3->5",
    "Keep two pointers n apart.", "A dummy head handles removing the head.",
    "Advance fast n steps, then move both until fast reaches the end; unlink slow.next.",
    `def removeNthFromEnd(head, n):
    d = ListNode(0, head)
    s = f = d
    for _ in range(n): f = f.next
    while f.next: s, f = s.next, f.next
    s.next = s.next.next
    return d.next`,
    "O(n)", "O(1)", "Off-by-one gap; no dummy.", "Single pass proof."],
  [2, "Add Two Numbers", "add-two-numbers", "M", "Linked List",
    "Digits stored in reverse order.", "2->4->3 + 5->6->4 = 7->0->8",
    "Simulate grade-school addition with a carry.", "Continue while either list or carry remains.",
    "Loop adding digits and carry, building a new list.",
    `def addTwoNumbers(a, b):
    d = t = ListNode()
    c = 0
    while a or b or c:
        c += (a.val if a else 0) + (b.val if b else 0)
        t.next = ListNode(c % 10); t = t.next
        c //= 10
        a = a.next if a else None
        b = b.next if b else None
    return d.next`,
    "O(max(m,n))", "O(max(m,n))", "Dropping the final carry.", "Digits stored in forward order (LC 445)."],
  [138, "Copy List with Random Pointer", "copy-list-with-random-pointer", "M", "Linked List",
    "Deep copy.", "Nodes with next and random pointers.",
    "Map each original node to its copy.", "Two passes: create copies, then wire pointers.",
    "Dict old->new; first pass creates nodes, second sets next and random.",
    `def copyRandomList(head):
    m = {None: None}
    c = head
    while c:
        m[c] = Node(c.val); c = c.next
    c = head
    while c:
        m[c].next = m[c.next]; m[c].random = m[c.random]; c = c.next
    return m[head]`,
    "O(n)", "O(n)", "Pointing copies at original nodes.", "O(1) space interleaving trick."],
  [146, "LRU Cache", "lru-cache", "M", "Linked List",
    "get and put in O(1).", "capacity 2: put(1,1) put(2,2) get(1)=1 put(3,3) get(2)=-1",
    "Hash map for lookup plus an ordering structure.", "Doubly linked list gives O(1) move-to-front and eviction.",
    "OrderedDict does it directly; manually: hashmap to nodes of a doubly linked list with sentinels.",
    `from collections import OrderedDict
class LRUCache:
    def __init__(self, capacity):
        self.cap, self.d = capacity, OrderedDict()
    def get(self, key):
        if key not in self.d: return -1
        self.d.move_to_end(key)
        return self.d[key]
    def put(self, key, value):
        self.d[key] = value
        self.d.move_to_end(key)
        if len(self.d) > self.cap: self.d.popitem(last=False)`,
    "O(1)", "O(capacity)", "Not refreshing recency on get; evicting wrong end.", "LFU cache (LC 460)."],
  [23, "Merge k Sorted Lists", "merge-k-sorted-lists", "H", "Linked List",
    "k lists, total N nodes.", "[[1,4,5],[1,3,4],[2,6]] -> [1,1,2,3,4,4,5,6]",
    "Always need the smallest head among k lists.", "A min-heap of heads, or divide and conquer.",
    "Heap of (val, index, node); pop smallest, push its next.",
    `import heapq
def mergeKLists(lists):
    h = [(n.val, i, n) for i, n in enumerate(lists) if n]
    heapq.heapify(h)
    d = t = ListNode()
    while h:
        _, i, n = heapq.heappop(h)
        t.next = n; t = n
        if n.next: heapq.heappush(h, (n.next.val, i, n.next))
    return d.next`,
    "O(N log k)", "O(k)", "Heap tie comparing nodes (add an index).", "Divide and conquer without a heap."],
  [25, "Reverse Nodes in k-Group", "reverse-nodes-in-k-group", "H", "Linked List",
    "O(1) extra space.", "1->2->3->4->5, k=2 -> 2->1->4->3->5",
    "Check that k nodes remain before reversing.", "Reverse a segment and reconnect to neighbours.",
    "For each group: find kth node, reverse k nodes, link previous group tail to new head and move on.",
    `def reverseKGroup(head, k):
    d = ListNode(0, head); gp = d
    while True:
        kth = gp
        for _ in range(k):
            kth = kth.next
            if not kth: return d.next
        nxt = kth.next
        prev, cur = nxt, gp.next
        while cur is not nxt:
            cur.next, prev, cur = prev, cur, cur.next
        tmp = gp.next
        gp.next = kth
        gp = tmp`,
    "O(n)", "O(1)", "Reversing a short last group; losing connections.", "Reverse alternating groups."],
  [287, "Find the Duplicate Number", "find-the-duplicate-number", "M", "Linked List",
    "n+1 numbers in 1..n; no modifying; O(1) space.", "[1,3,4,2,2] -> 2",
    "Treat i -> nums[i] as a linked list.", "The duplicate is the cycle entrance.",
    "Floyd's cycle detection, then restart one pointer from 0 to find the entrance.",
    `def findDuplicate(nums):
    s = f = 0
    while True:
        s, f = nums[s], nums[nums[f]]
        if s == f: break
    s2 = 0
    while s != s2:
        s, s2 = nums[s], nums[s2]
    return s`,
    "O(n)", "O(1)", "Starting at index 0 vs a value; mutating the array.", "Why does phase 2 work?"],

  // ---------- Stack & Queue ----------
  [20, "Valid Parentheses", "valid-parentheses", "E", "Stack & Queue",
    "String of ()[]{}.", "'([)]' -> false",
    "Closers must match the latest opener.", "Use a stack and a closer->opener map.",
    "Push openers; on a closer pop and compare; stack must be empty at the end.",
    `def isValid(s):
    m, st = {')': '(', ']': '[', '}': '{'}, []
    for c in s:
        if c in m:
            if not st or st.pop() != m[c]: return False
        else:
            st.append(c)
    return not st`,
    "O(n)", "O(n)", "Popping from an empty stack; not checking leftover openers.", "Minimum add to make valid."],
  [155, "Min Stack", "min-stack", "M", "Stack & Queue",
    "All operations O(1).", "push -2,0,-3; getMin=-3; pop; top=0; getMin=-2",
    "Remember the minimum at each depth.", "Store (value, min so far) pairs.",
    "Stack of tuples where each holds the min including itself.",
    `class MinStack:
    def __init__(self): self.s = []
    def push(self, v): self.s.append((v, min(v, self.s[-1][1]) if self.s else v))
    def pop(self): self.s.pop()
    def top(self): return self.s[-1][0]
    def getMin(self): return self.s[-1][1]`,
    "O(1)", "O(n)", "Recomputing min on pop.", "Support getMax too; O(1) extra space trick."],
  [150, "Evaluate Reverse Polish Notation", "evaluate-reverse-polish-notation", "M", "Stack & Queue",
    "Division truncates toward zero.", "['2','1','+','3','*'] -> 9",
    "Operands wait on a stack for their operator.", "Pop b then a for non-commutative ops.",
    "Push numbers; on an operator pop two, apply, push result. Use int(a/b) for truncation.",
    `def evalRPN(tokens):
    st = []
    for t in tokens:
        if t in "+-*/" and len(t) == 1:
            b, a = st.pop(), st.pop()
            st.append(a + b if t == '+' else a - b if t == '-' else a * b if t == '*' else int(a / b))
        else:
            st.append(int(t))
    return st[0]`,
    "O(n)", "O(n)", "Operand order; // rounds toward -inf; mistaking '-3' as operator.", "Infix to postfix (shunting yard)."],
  [739, "Daily Temperatures", "daily-temperatures", "M", "Stack & Queue",
    "n <= 10^5.", "[73,74,75,71,69,72,76,73] -> [1,1,4,2,1,1,0,0]",
    "Next greater element.", "Stack of indices with decreasing temperatures.",
    "Monotonic decreasing stack; when a warmer day arrives, pop and record the distance.",
    `def dailyTemperatures(t):
    res, st = [0] * len(t), []
    for i, x in enumerate(t):
        while st and t[st[-1]] < x:
            j = st.pop(); res[j] = i - j
        st.append(i)
    return res`,
    "O(n)", "O(n)", "Storing values instead of indices.", "Circular array version (LC 503)."],
  [853, "Car Fleet", "car-fleet", "M", "Stack & Queue",
    "Cars never pass each other.", "target=12, pos=[10,8,0,5,3], speed=[2,4,1,1,3] -> 3",
    "Sort by position; compute arrival time.", "A car with an earlier time ahead merges into that fleet.",
    "Sort by position descending; use a stack of arrival times; push only if time exceeds the top.",
    `def carFleet(target, position, speed):
    st = []
    for p, s in sorted(zip(position, speed), reverse=True):
        t = (target - p) / s
        if not st or t > st[-1]: st.append(t)
    return len(st)`,
    "O(n log n)", "O(n)", "Sorting ascending; comparing with the wrong neighbour.", "What if cars can pass?"],
  [84, "Largest Rectangle in Histogram", "largest-rectangle-in-histogram", "H", "Stack & Queue",
    "n <= 10^5.", "[2,1,5,6,2,3] -> 10",
    "For each bar find the nearest shorter bar left and right.", "Monotonic increasing stack of (start index, height).",
    "On a shorter bar, pop taller ones computing area with their start index; push with extended start.",
    `def largestRectangleArea(h):
    st, best = [], 0
    for i, x in enumerate(h + [0]):
        start = i
        while st and st[-1][1] > x:
            idx, ht = st.pop()
            best = max(best, ht * (i - idx)); start = idx
        st.append((start, x))
    return best`,
    "O(n)", "O(n)", "Forgetting the final flush (sentinel 0); wrong start index.", "Maximal rectangle in a binary matrix (LC 85)."],
  [232, "Implement Queue using Stacks", "implement-queue-using-stacks", "E", "Stack & Queue",
    "Use two stacks.", "push 1, push 2, peek=1, pop=1",
    "Stack reverses order; two reversals restore FIFO.", "Only refill the output stack when empty.",
    "Input stack for pushes; output stack for pops, refilled by popping all of input when empty. Amortized O(1).",
    `class MyQueue:
    def __init__(self): self.a, self.b = [], []
    def push(self, x): self.a.append(x)
    def _move(self):
        if not self.b:
            while self.a: self.b.append(self.a.pop())
    def pop(self): self._move(); return self.b.pop()
    def peek(self): self._move(); return self.b[-1]
    def empty(self): return not self.a and not self.b`,
    "O(1) amortized", "O(n)", "Moving elements on every operation.", "Queue with two stacks vs stack with two queues."],
  [496, "Next Greater Element I", "next-greater-element-i", "E", "Stack & Queue",
    "nums1 subset of nums2.", "[4,1,2], [1,3,4,2] -> [-1,3,-1]",
    "Precompute next greater for nums2.", "Monotonic stack plus dict.",
    "Scan nums2 with a decreasing stack; popped values have x as next greater.",
    `def nextGreaterElement(nums1, nums2):
    ng, st = {}, []
    for x in nums2:
        while st and st[-1] < x: ng[st.pop()] = x
        st.append(x)
    return [ng.get(x, -1) for x in nums1]`,
    "O(n+m)", "O(m)", "Brute force O(nm).", "Circular array (LC 503)."],

  // ---------- Trees & BST ----------
  [226, "Invert Binary Tree", "invert-binary-tree", "E", "Trees & BST",
    "Up to 100 nodes.", "[4,2,7,1,3,6,9] -> [4,7,2,9,6,3,1]",
    "Swap children at every node.", "Recursion on both subtrees.",
    "DFS: swap left and right, recurse.",
    `def invertTree(root):
    if root:
        root.left, root.right = invertTree(root.right), invertTree(root.left)
    return root`,
    "O(n)", "O(h)", "Forgetting the null base case.", "Do it iteratively."],
  [104, "Maximum Depth of Binary Tree", "maximum-depth-of-binary-tree", "E", "Trees & BST",
    "Up to 10^4 nodes.", "[3,9,20,null,null,15,7] -> 3",
    "Depth = 1 + max(left, right).", "Base case: null has depth 0.",
    "Recursive DFS (or BFS counting levels).",
    `def maxDepth(root):
    return 1 + max(maxDepth(root.left), maxDepth(root.right)) if root else 0`,
    "O(n)", "O(h)", "Counting edges vs nodes.", "Minimum depth (leaf definition)."],
  [543, "Diameter of Binary Tree", "diameter-of-binary-tree", "E", "Trees & BST",
    "Longest path in edges, may skip root.", "[1,2,3,4,5] -> 3",
    "Path through a node = leftHeight + rightHeight.", "Compute heights and update a global best.",
    "Post-order DFS returning height while recording left+right in a nonlocal max.",
    `def diameterOfBinaryTree(root):
    best = 0
    def h(n):
        nonlocal best
        if not n: return 0
        l, r = h(n.left), h(n.right)
        best = max(best, l + r)
        return 1 + max(l, r)
    h(root)
    return best`,
    "O(n)", "O(h)", "Only considering paths through the root.", "Binary tree maximum path sum."],
  [110, "Balanced Binary Tree", "balanced-binary-tree", "E", "Trees & BST",
    "Height-balanced at every node.", "[3,9,20,null,null,15,7] -> true",
    "Avoid recomputing heights at each node.", "Return -1 as a sentinel for unbalanced.",
    "Single DFS returning height or -1 on imbalance.",
    `def isBalanced(root):
    def h(n):
        if not n: return 0
        l = h(n.left)
        if l < 0: return -1
        r = h(n.right)
        if r < 0 or abs(l - r) > 1: return -1
        return 1 + max(l, r)
    return h(root) >= 0`,
    "O(n)", "O(h)", "O(n^2) by calling height repeatedly.", "AVL rotations."],
  [100, "Same Tree", "same-tree", "E", "Trees & BST",
    "Structure and values equal.", "[1,2,3],[1,2,3] -> true",
    "Compare roots, then subtrees.", "Both null is true; one null is false.",
    "Recursive simultaneous traversal.",
    `def isSameTree(p, q):
    if not p or not q: return p is q
    return p.val == q.val and isSameTree(p.left, q.left) and isSameTree(p.right, q.right)`,
    "O(n)", "O(h)", "Comparing only values.", "Subtree of another tree."],
  [572, "Subtree of Another Tree", "subtree-of-another-tree", "E", "Trees & BST",
    "subRoot may match anywhere.", "root=[3,4,5,1,2], sub=[4,1,2] -> true",
    "At each node ask if the trees are identical.", "Reuse isSameTree.",
    "DFS root; at each node call isSameTree against subRoot.",
    `def isSubtree(root, sub):
    def same(a, b):
        if not a or not b: return a is b
        return a.val == b.val and same(a.left, b.left) and same(a.right, b.right)
    if not root: return False
    return same(root, sub) or isSubtree(root.left, sub) or isSubtree(root.right, sub)`,
    "O(m*n)", "O(h)", "Matching a partial subtree (must include all descendants).", "O(m+n) via serialization or hashing."],
  [235, "Lowest Common Ancestor of a Binary Search Tree", "lowest-common-ancestor-of-a-binary-search-tree", "M", "Trees & BST",
    "p and q exist in the BST.", "root=[6,2,8,0,4,7,9], p=2,q=8 -> 6",
    "Use BST ordering.", "The LCA is where p and q diverge.",
    "Walk down: both smaller go left; both larger go right; otherwise current node.",
    `def lowestCommonAncestor(root, p, q):
    while root:
        if p.val < root.val and q.val < root.val: root = root.left
        elif p.val > root.val and q.val > root.val: root = root.right
        else: return root`,
    "O(h)", "O(1)", "Ignoring that a node can be its own ancestor.", "General binary tree LCA (LC 236)."],
  [102, "Binary Tree Level Order Traversal", "binary-tree-level-order-traversal", "M", "Trees & BST",
    "Return list of levels.", "[3,9,20,null,null,15,7] -> [[3],[9,20],[15,7]]",
    "BFS with a queue.", "Snapshot the queue size per level.",
    "Process exactly len(queue) nodes per iteration.",
    `from collections import deque
def levelOrder(root):
    res, q = [], deque([root] if root else [])
    while q:
        res.append([])
        for _ in range(len(q)):
            n = q.popleft()
            res[-1].append(n.val)
            if n.left: q.append(n.left)
            if n.right: q.append(n.right)
    return res`,
    "O(n)", "O(w)", "Mixing levels together.", "Zigzag order (LC 103)."],
  [199, "Binary Tree Right Side View", "binary-tree-right-side-view", "M", "Trees & BST",
    "Nodes visible from the right.", "[1,2,3,null,5,null,4] -> [1,3,4]",
    "Last node of each level.", "BFS level order.",
    "Level-order BFS and take the last element in each level.",
    `from collections import deque
def rightSideView(root):
    res, q = [], deque([root] if root else [])
    while q:
        res.append(q[-1].val)
        for _ in range(len(q)):
            n = q.popleft()
            if n.left: q.append(n.left)
            if n.right: q.append(n.right)
    return res`,
    "O(n)", "O(w)", "Only following right children.", "Left view / DFS version."],
  [1448, "Count Good Nodes in Binary Tree", "count-good-nodes-in-binary-tree", "M", "Trees & BST",
    "Good: no larger value on path from root.", "[3,1,4,3,null,1,5] -> 4",
    "Carry the max value seen on the path.", "DFS with a parameter.",
    "DFS(node, maxSoFar); count when node.val >= maxSoFar.",
    `def goodNodes(root):
    def d(n, m):
        if not n: return 0
        return (n.val >= m) + d(n.left, max(m, n.val)) + d(n.right, max(m, n.val))
    return d(root, root.val)`,
    "O(n)", "O(h)", "Using > instead of >=.", "Count nodes bigger than all their descendants."],
  [98, "Validate Binary Search Tree", "validate-binary-search-tree", "M", "Trees & BST",
    "Strict BST.", "[5,1,4,null,null,3,6] -> false",
    "Checking only parent/child is insufficient.", "Pass (low, high) bounds down.",
    "DFS narrowing the valid range for each subtree; or check inorder strictly increasing.",
    `def isValidBST(root):
    def v(n, lo, hi):
        if not n: return True
        if not (lo < n.val < hi): return False
        return v(n.left, lo, n.val) and v(n.right, n.val, hi)
    return v(root, float('-inf'), float('inf'))`,
    "O(n)", "O(h)", "Only comparing to direct children.", "Recover a BST with two swapped nodes."],
  [230, "Kth Smallest Element in a BST", "kth-smallest-element-in-a-bst", "M", "Trees & BST",
    "1 <= k <= n.", "[3,1,4,null,2], k=1 -> 1",
    "Inorder traversal of a BST is sorted.", "Stop after k nodes.",
    "Iterative inorder with a stack; decrement k on each visit.",
    `def kthSmallest(root, k):
    st, n = [], root
    while st or n:
        while n: st.append(n); n = n.left
        n = st.pop(); k -= 1
        if k == 0: return n.val
        n = n.right`,
    "O(h + k)", "O(h)", "Traversing the whole tree.", "Frequent inserts/deletes: augment nodes with subtree size."],
  [105, "Construct Binary Tree from Preorder and Inorder Traversal", "construct-binary-tree-from-preorder-and-inorder-traversal", "M", "Trees & BST",
    "Unique values.", "preorder=[3,9,20,15,7], inorder=[9,3,15,20,7] -> [3,9,20,null,null,15,7]",
    "Preorder's first element is the root.", "Locate the root in inorder to split left/right sizes.",
    "Index map of inorder; recursive build consuming preorder sequentially.",
    `def buildTree(preorder, inorder):
    idx = {v: i for i, v in enumerate(inorder)}
    it = iter(preorder)
    def build(lo, hi):
        if lo > hi: return None
        v = next(it)
        n = TreeNode(v)
        m = idx[v]
        n.left = build(lo, m - 1)
        n.right = build(m + 1, hi)
        return n
    return build(0, len(inorder) - 1)`,
    "O(n)", "O(n)", "Building right before left; slicing causing O(n^2).", "From inorder and postorder."],
  [124, "Binary Tree Maximum Path Sum", "binary-tree-maximum-path-sum", "H", "Trees & BST",
    "Values can be negative; path need not use root.", "[-10,9,20,null,null,15,7] -> 42",
    "At a node the best 'bend' path is val + left gain + right gain.", "Return only one branch upward; ignore negative gains.",
    "Post-order DFS; gain = max(0, child); update global best with val+l+r; return val+max(l,r).",
    `def maxPathSum(root):
    best = float('-inf')
    def g(n):
        nonlocal best
        if not n: return 0
        l, r = max(0, g(n.left)), max(0, g(n.right))
        best = max(best, n.val + l + r)
        return n.val + max(l, r)
    g(root)
    return best`,
    "O(n)", "O(h)", "Returning both branches upward; initialising best to 0.", "Return the path itself."],
  [297, "Serialize and Deserialize Binary Tree", "serialize-and-deserialize-binary-tree", "H", "Trees & BST",
    "Any format allowed.", "[1,2,3,null,null,4,5] round trips",
    "Preorder with null markers is uniquely decodable.", "Use an iterator over tokens when decoding.",
    "Serialize with preorder and '#' for null; deserialize recursively with an iterator.",
    `class Codec:
    def serialize(self, root):
        out = []
        def d(n):
            if not n: out.append('#'); return
            out.append(str(n.val)); d(n.left); d(n.right)
        d(root)
        return ','.join(out)
    def deserialize(self, data):
        it = iter(data.split(','))
        def b():
            v = next(it)
            if v == '#': return None
            n = TreeNode(int(v)); n.left = b(); n.right = b()
            return n
        return b()`,
    "O(n)", "O(n)", "Ambiguity without null markers; delimiter issues with negatives.", "Compact encoding for a BST."],

  // ---------- Heap ----------
  [703, "Kth Largest Element in a Stream", "kth-largest-element-in-a-stream", "E", "Heap",
    "Stream of adds.", "k=3, [4,5,8,2]; add 3 -> 4",
    "Only the top k matter.", "Min-heap of size k; its root is the answer.",
    "Maintain a min-heap with k largest values.",
    `import heapq
class KthLargest:
    def __init__(self, k, nums):
        self.k, self.h = k, nums
        heapq.heapify(self.h)
        while len(self.h) > k: heapq.heappop(self.h)
    def add(self, val):
        heapq.heappush(self.h, val)
        if len(self.h) > self.k: heapq.heappop(self.h)
        return self.h[0]`,
    "O(log k) per add", "O(k)", "Using a max-heap of everything.", "Support removals."],
  [1046, "Last Stone Weight", "last-stone-weight", "E", "Heap",
    "Smash two heaviest each round.", "[2,7,4,1,8,1] -> 1",
    "Need the two largest repeatedly.", "Python heapq is a min-heap: negate.",
    "Max-heap via negatives; pop two, push the difference if nonzero.",
    `import heapq
def lastStoneWeight(stones):
    h = [-s for s in stones]
    heapq.heapify(h)
    while len(h) > 1:
        a, b = heapq.heappop(h), heapq.heappop(h)
        if a != b: heapq.heappush(h, a - b)
    return -h[0] if h else 0`,
    "O(n log n)", "O(n)", "Sign errors with negation.", "Counting sort variant."],
  [973, "K Closest Points to Origin", "k-closest-points-to-origin", "M", "Heap",
    "Euclidean distance.", "[[1,3],[-2,2]], k=1 -> [[-2,2]]",
    "Compare squared distances, no sqrt.", "Max-heap of size k, or quickselect.",
    "Use heapq.nsmallest or a size-k max-heap on squared distance.",
    `import heapq
def kClosest(points, k):
    return heapq.nsmallest(k, points, key=lambda p: p[0] * p[0] + p[1] * p[1])`,
    "O(n log k)", "O(k)", "Using sqrt with float issues.", "Quickselect for O(n) average."],
  [215, "Kth Largest Element in an Array", "kth-largest-element-in-an-array", "M", "Heap",
    "Not distinct.", "[3,2,1,5,6,4], k=2 -> 5",
    "Sorting works; can you do better?", "Min-heap of size k or quickselect.",
    "Keep a min-heap of the k largest; the root is the answer.",
    `import heapq
def findKthLargest(nums, k):
    h = nums[:k]
    heapq.heapify(h)
    for x in nums[k:]:
        if x > h[0]: heapq.heapreplace(h, x)
    return h[0]`,
    "O(n log k)", "O(k)", "Off-by-one on kth.", "Quickselect and its worst case."],
  [621, "Task Scheduler", "task-scheduler", "M", "Heap",
    "Cooldown n between same tasks.", "tasks=AAABBB, n=2 -> 8",
    "The most frequent task dictates the frame.", "Idle slots are bounded by (maxFreq-1)*(n+1)+countOfMax.",
    "Formula: max(len(tasks), (maxf-1)*(n+1) + numTasksWithMaxf).",
    `from collections import Counter
def leastInterval(tasks, n):
    c = Counter(tasks)
    mx = max(c.values())
    cnt = sum(1 for v in c.values() if v == mx)
    return max(len(tasks), (mx - 1) * (n + 1) + cnt)`,
    "O(n)", "O(1)", "Forgetting the max with len(tasks).", "Return the actual schedule with a heap."],
  [295, "Find Median from Data Stream", "find-median-from-data-stream", "H", "Heap",
    "addNum / findMedian.", "add 1,2 -> 1.5; add 3 -> 2",
    "Split the data into a smaller half and a larger half.", "Max-heap for lower half, min-heap for upper; keep sizes balanced.",
    "Push to low (negated), move its top to high, rebalance so low has >= elements.",
    `import heapq
class MedianFinder:
    def __init__(self): self.lo, self.hi = [], []
    def addNum(self, num):
        heapq.heappush(self.lo, -num)
        heapq.heappush(self.hi, -heapq.heappop(self.lo))
        if len(self.hi) > len(self.lo):
            heapq.heappush(self.lo, -heapq.heappop(self.hi))
    def findMedian(self):
        if len(self.lo) > len(self.hi): return -self.lo[0]
        return (-self.lo[0] + self.hi[0]) / 2`,
    "O(log n) add, O(1) median", "O(n)", "Unbalanced heaps; sign handling.", "Sliding window median."],

  // ---------- Intervals ----------
  [57, "Insert Interval", "insert-interval", "M", "Intervals",
    "Sorted non-overlapping intervals.", "[[1,3],[6,9]], [2,5] -> [[1,5],[6,9]]",
    "Three phases: before, overlapping, after.", "Merge while start <= newEnd.",
    "Append intervals ending before new; merge overlapping by min/max; append the rest.",
    `def insert(intervals, new):
    res, i, n = [], 0, len(intervals)
    while i < n and intervals[i][1] < new[0]:
        res.append(intervals[i]); i += 1
    while i < n and intervals[i][0] <= new[1]:
        new = [min(new[0], intervals[i][0]), max(new[1], intervals[i][1])]; i += 1
    res.append(new)
    return res + intervals[i:]`,
    "O(n)", "O(n)", "Strict vs non-strict overlap.", "Unsorted input."],
  [56, "Merge Intervals", "merge-intervals", "M", "Intervals",
    "Overlapping touches count.", "[[1,3],[2,6],[8,10],[15,18]] -> [[1,6],[8,10],[15,18]]",
    "Sort by start.", "Compare with the last merged interval.",
    "Sort, then extend the last interval's end or append a new one.",
    `def merge(intervals):
    res = []
    for s, e in sorted(intervals):
        if res and s <= res[-1][1]: res[-1][1] = max(res[-1][1], e)
        else: res.append([s, e])
    return res`,
    "O(n log n)", "O(n)", "Using the new end instead of max.", "Meeting rooms / intersection of two lists."],
  [435, "Non-overlapping Intervals", "non-overlapping-intervals", "M", "Intervals",
    "Minimum removals.", "[[1,2],[2,3],[3,4],[1,3]] -> 1",
    "Equivalent to keeping the maximum number of compatible intervals.", "Sort by end and greedily keep.",
    "Sort by end; keep if start >= last end, otherwise count a removal.",
    `def eraseOverlapIntervals(intervals):
    intervals.sort(key=lambda x: x[1])
    end, rem = float('-inf'), 0
    for s, e in intervals:
        if s >= end: end = e
        else: rem += 1
    return rem`,
    "O(n log n)", "O(1)", "Sorting by start.", "Activity selection proof."],
  [452, "Minimum Number of Arrows to Burst Balloons", "minimum-number-of-arrows-to-burst-balloons", "M", "Intervals",
    "Closed intervals.", "[[10,16],[2,8],[1,6],[7,12]] -> 2",
    "Shoot at the end of the first-ending balloon.", "Sort by end.",
    "Sort by end; a new arrow is needed when start > last arrow position.",
    `def findMinArrowShots(points):
    points.sort(key=lambda x: x[1])
    arrows, pos = 0, float('-inf')
    for s, e in points:
        if s > pos: arrows += 1; pos = e
    return arrows`,
    "O(n log n)", "O(1)", "Using >= (touching intervals share an arrow).", "Meeting rooms II."],
  [253, "Meeting Rooms II", "meeting-rooms-ii", "M", "Intervals",
    "Minimum concurrent rooms.", "[[0,30],[5,10],[15,20]] -> 2",
    "Track end times of ongoing meetings.", "Min-heap of end times.",
    "Sort by start; pop the heap if the earliest end <= start; push the new end; heap size is the answer.",
    `import heapq
def minMeetingRooms(intervals):
    h = []
    for s, e in sorted(intervals):
        if h and h[0] <= s: heapq.heapreplace(h, e)
        else: heapq.heappush(h, e)
    return len(h)`,
    "O(n log n)", "O(n)", "Using < instead of <=.", "Return the assignment of rooms."],

  // ---------- Greedy ----------
  [53, "Maximum Subarray", "maximum-subarray", "M", "Greedy",
    "At least one element.", "[-2,1,-3,4,-1,2,1,-5,4] -> 6",
    "Drop a running sum that goes negative.", "Kadane's algorithm.",
    "cur = max(x, cur + x); best = max(best, cur).",
    `def maxSubArray(nums):
    cur = best = nums[0]
    for x in nums[1:]:
        cur = max(x, cur + x)
        best = max(best, cur)
    return best`,
    "O(n)", "O(1)", "Initialising best to 0 (all-negative arrays).", "Divide and conquer version; return indices."],
  [55, "Jump Game", "jump-game", "M", "Greedy",
    "nums[i] is max jump length.", "[2,3,1,1,4] -> true",
    "Track the farthest reachable index.", "If i exceeds farthest, you are stuck.",
    "Scan and update farthest = max(farthest, i + nums[i]).",
    `def canJump(nums):
    far = 0
    for i, x in enumerate(nums):
        if i > far: return False
        far = max(far, i + x)
    return True`,
    "O(n)", "O(1)", "DP O(n^2) when greedy works.", "Minimum jumps."],
  [45, "Jump Game II", "jump-game-ii", "M", "Greedy",
    "Always reachable.", "[2,3,1,1,4] -> 2",
    "Think in BFS levels.", "Track current range end and farthest in the next level.",
    "Greedy windows: when i hits the current end, increment jumps and extend end to farthest.",
    `def jump(nums):
    jumps = end = far = 0
    for i in range(len(nums) - 1):
        far = max(far, i + nums[i])
        if i == end: jumps += 1; end = far
    return jumps`,
    "O(n)", "O(1)", "Iterating to the last index inclusive.", "Return the path."],
  [134, "Gas Station", "gas-station", "M", "Greedy",
    "Circular route; unique answer.", "gas=[1,2,3,4,5], cost=[3,4,5,1,2] -> 3",
    "If total gas < total cost it is impossible.", "If tank drops below 0 at i, start can't be in 0..i.",
    "Single pass: reset start to i+1 whenever the running tank goes negative.",
    `def canCompleteCircuit(gas, cost):
    if sum(gas) < sum(cost): return -1
    tank = start = 0
    for i in range(len(gas)):
        tank += gas[i] - cost[i]
        if tank < 0: tank, start = 0, i + 1
    return start`,
    "O(n)", "O(1)", "Brute-force O(n^2).", "Why does the reset argument hold?"],
  [846, "Hand of Straights", "hand-of-straights", "M", "Greedy",
    "Groups of size groupSize consecutive.", "hand=[1,2,3,6,2,3,4,7,8], 3 -> true",
    "The smallest card must start a group.", "Use a sorted counter.",
    "Process smallest remaining; decrement its group's counts, failing if any is missing.",
    `from collections import Counter
def isNStraightHand(hand, k):
    if len(hand) % k: return False
    c = Counter(hand)
    for x in sorted(c):
        if c[x]:
            n = c[x]
            for y in range(x, x + k):
                if c[y] < n: return False
                c[y] -= n
    return True`,
    "O(n log n)", "O(n)", "Not checking divisibility first.", "Merge triplets (LC 1296 equivalent)."],
  [763, "Partition Labels", "partition-labels", "M", "Greedy",
    "Each letter in at most one part.", "'ababcbacadefegdehijhklij' -> [9,7,8]",
    "Record each letter's last index.", "Extend the current part's end as you scan.",
    "Scan; end = max(end, last[c]); when i == end cut a part.",
    `def partitionLabels(s):
    last = {c: i for i, c in enumerate(s)}
    res, start, end = [], 0, 0
    for i, c in enumerate(s):
        end = max(end, last[c])
        if i == end:
            res.append(end - start + 1); start = i + 1
    return res`,
    "O(n)", "O(26)", "Cutting at first repeat.", "Minimize parts under a constraint."],

  // ---------- Backtracking ----------
  [78, "Subsets", "subsets", "M", "Backtracking",
    "Distinct elements.", "[1,2,3] -> 8 subsets",
    "For each element: include or exclude.", "Or build by extending each existing subset.",
    "Backtrack with a start index, recording the path at every node.",
    `def subsets(nums):
    res, path = [], []
    def bt(i):
        res.append(path[:])
        for j in range(i, len(nums)):
            path.append(nums[j]); bt(j + 1); path.pop()
    bt(0)
    return res`,
    "O(n * 2^n)", "O(n)", "Appending the path without copying.", "With duplicates (LC 90)."],
  [39, "Combination Sum", "combination-sum", "M", "Backtracking",
    "Distinct candidates reusable.", "[2,3,6,7], 7 -> [[2,2,3],[7]]",
    "Reuse means recurse with the same index.", "Prune when the remaining target is negative.",
    "DFS(start, remaining) iterating candidates from start.",
    `def combinationSum(c, target):
    res, path = [], []
    def bt(i, rem):
        if rem == 0: res.append(path[:]); return
        for j in range(i, len(c)):
            if c[j] <= rem:
                path.append(c[j]); bt(j, rem - c[j]); path.pop()
    bt(0, target)
    return res`,
    "O(2^t) roughly", "O(t / min)", "Producing permutations of the same combination.", "Each used once with duplicates (LC 40)."],
  [40, "Combination Sum II", "combination-sum-ii", "M", "Backtracking",
    "Duplicates in input, each used once.", "[10,1,2,7,6,1,5], 8 -> [[1,1,6],[1,2,5],[1,7],[2,6]]",
    "Sort so duplicates are adjacent.", "Skip equal siblings at the same depth.",
    "Sorted backtracking; skip j>i with c[j]==c[j-1]; move to j+1.",
    `def combinationSum2(c, target):
    c.sort(); res, path = [], []
    def bt(i, rem):
        if rem == 0: res.append(path[:]); return
        for j in range(i, len(c)):
            if j > i and c[j] == c[j - 1]: continue
            if c[j] > rem: break
            path.append(c[j]); bt(j + 1, rem - c[j]); path.pop()
    bt(0, target)
    return res`,
    "O(2^n)", "O(n)", "Skipping with j>0 instead of j>i.", "Count only."],
  [46, "Permutations", "permutations", "M", "Backtracking",
    "Distinct integers.", "[1,2,3] -> 6 permutations",
    "Choose any unused element at each position.", "Track used flags.",
    "Backtrack building a path, marking used elements.",
    `def permute(nums):
    res, path, used = [], [], [False] * len(nums)
    def bt():
        if len(path) == len(nums): res.append(path[:]); return
        for i, x in enumerate(nums):
            if not used[i]:
                used[i] = True; path.append(x); bt(); path.pop(); used[i] = False
    bt()
    return res`,
    "O(n * n!)", "O(n)", "Forgetting to unmark.", "With duplicates (LC 47)."],
  [90, "Subsets II", "subsets-ii", "M", "Backtracking",
    "Input has duplicates.", "[1,2,2] -> [[],[1],[1,2],[1,2,2],[2],[2,2]]",
    "Sort first.", "Skip duplicates at the same level.",
    "Sorted backtracking, skipping j>i when nums[j]==nums[j-1].",
    `def subsetsWithDup(nums):
    nums.sort(); res, path = [], []
    def bt(i):
        res.append(path[:])
        for j in range(i, len(nums)):
            if j > i and nums[j] == nums[j - 1]: continue
            path.append(nums[j]); bt(j + 1); path.pop()
    bt(0)
    return res`,
    "O(n * 2^n)", "O(n)", "Not sorting.", "Count distinct subsets."],
  [79, "Word Search", "word-search", "M", "Backtracking",
    "Cells not reused in one path.", "board ABCE/SFCS/ADEE, 'ABCCED' -> true",
    "DFS from every cell matching the first letter.", "Mark visited temporarily.",
    "DFS with in-place marking and restoration.",
    `def exist(board, word):
    R, C = len(board), len(board[0])
    def dfs(r, c, i):
        if i == len(word): return True
        if not (0 <= r < R and 0 <= c < C) or board[r][c] != word[i]: return False
        t, board[r][c] = board[r][c], '#'
        ok = any(dfs(r + dr, c + dc, i + 1) for dr, dc in ((1,0),(-1,0),(0,1),(0,-1)))
        board[r][c] = t
        return ok
    return any(dfs(r, c, 0) for r in range(R) for c in range(C))`,
    "O(R*C*4^L)", "O(L)", "Not restoring the cell.", "Word Search II with a trie."],
  [131, "Palindrome Partitioning", "palindrome-partitioning", "M", "Backtracking",
    "All palindromic partitions.", "'aab' -> [['a','a','b'],['aa','b']]",
    "Choose a prefix that is a palindrome, recurse on the rest.", "Precompute palindromes for speed.",
    "Backtrack on start index; check s[i:j+1] palindrome.",
    `def partition(s):
    res, path = [], []
    def bt(i):
        if i == len(s): res.append(path[:]); return
        for j in range(i, len(s)):
            t = s[i:j + 1]
            if t == t[::-1]:
                path.append(t); bt(j + 1); path.pop()
    bt(0)
    return res`,
    "O(n * 2^n)", "O(n)", "Not copying path.", "Minimum cuts (LC 132)."],
  [17, "Letter Combinations of a Phone Number", "letter-combinations-of-a-phone-number", "M", "Backtracking",
    "Digits 2-9.", "'23' -> ['ad','ae','af','bd',...]",
    "One letter per digit position.", "Handle the empty input.",
    "Backtrack over digits with a digit->letters map.",
    `def letterCombinations(digits):
    if not digits: return []
    m = {'2':'abc','3':'def','4':'ghi','5':'jkl','6':'mno','7':'pqrs','8':'tuv','9':'wxyz'}
    res = []
    def bt(i, cur):
        if i == len(digits): res.append(cur); return
        for ch in m[digits[i]]: bt(i + 1, cur + ch)
    bt(0, "")
    return res`,
    "O(4^n * n)", "O(n)", "Returning [''] for empty input.", "Iterative BFS version."],
  [51, "N-Queens", "n-queens", "H", "Backtracking",
    "n <= 9.", "n=4 -> 2 solutions",
    "Place one queen per row.", "Track columns and both diagonals in sets.",
    "Backtrack by row; conflict sets for col, r-c, r+c.",
    `def solveNQueens(n):
    cols, d1, d2, res, q = set(), set(), set(), [], []
    def bt(r):
        if r == n:
            res.append(['.' * c + 'Q' + '.' * (n - c - 1) for c in q]); return
        for c in range(n):
            if c in cols or r - c in d1 or r + c in d2: continue
            cols.add(c); d1.add(r - c); d2.add(r + c); q.append(c)
            bt(r + 1)
            cols.remove(c); d1.remove(r - c); d2.remove(r + c); q.pop()
    bt(0)
    return res`,
    "O(n!)", "O(n)", "Wrong diagonal keys.", "Count solutions only (LC 52)."],
  [22, "Generate Parentheses", "generate-parentheses", "M", "Backtracking",
    "n pairs.", "n=3 -> ['((()))','(()())','(())()','()(())','()()()']",
    "Only add ')' if it keeps the string valid.", "Track counts of open and close.",
    "Backtrack: add '(' if open<n; add ')' if close<open.",
    `def generateParenthesis(n):
    res = []
    def bt(s, o, c):
        if len(s) == 2 * n: res.append(s); return
        if o < n: bt(s + '(', o + 1, c)
        if c < o: bt(s + ')', o, c + 1)
    bt("", 0, 0)
    return res`,
    "O(4^n / sqrt n)", "O(n)", "Generating all and filtering.", "Catalan number reasoning."],

  // ---------- Graphs ----------
  [200, "Number of Islands", "number-of-islands", "M", "Graphs",
    "Grid of '1'/'0'.", "Classic 4-row grid -> 3",
    "Each island is a connected component.", "Flood fill from each unvisited land cell.",
    "DFS/BFS sinking visited land; count starts.",
    `def numIslands(grid):
    R, C, n = len(grid), len(grid[0]), 0
    def dfs(r, c):
        if not (0 <= r < R and 0 <= c < C) or grid[r][c] != '1': return
        grid[r][c] = '0'
        dfs(r+1, c); dfs(r-1, c); dfs(r, c+1); dfs(r, c-1)
    for r in range(R):
        for c in range(C):
            if grid[r][c] == '1': n += 1; dfs(r, c)
    return n`,
    "O(R*C)", "O(R*C)", "Recursion depth on big grids (use BFS); diagonals.", "Count islands as cells are added (LC 305)."],
  [695, "Max Area of Island", "max-area-of-island", "M", "Graphs",
    "Grid of 0/1.", "Area of largest 4-connected island.",
    "DFS returning area.", "Mark visited by zeroing.",
    "For each land cell DFS summing 1 + neighbours; track max.",
    `def maxAreaOfIsland(grid):
    R, C = len(grid), len(grid[0])
    def dfs(r, c):
        if not (0 <= r < R and 0 <= c < C) or not grid[r][c]: return 0
        grid[r][c] = 0
        return 1 + dfs(r+1, c) + dfs(r-1, c) + dfs(r, c+1) + dfs(r, c-1)
    return max(dfs(r, c) for r in range(R) for c in range(C))`,
    "O(R*C)", "O(R*C)", "Double counting.", "Perimeter of island (LC 463)."],
  [133, "Clone Graph", "clone-graph", "M", "Graphs",
    "Connected undirected graph.", "Adjacency list -> deep copy",
    "Map original to clone to handle cycles.", "Create the clone before recursing on neighbors.",
    "DFS with a dict old->new.",
    `def cloneGraph(node):
    m = {}
    def dfs(n):
        if n in m: return m[n]
        c = m[n] = Node(n.val)
        c.neighbors = [dfs(x) for x in n.neighbors]
        return c
    return dfs(node) if node else None`,
    "O(V+E)", "O(V)", "Infinite recursion without a visited map.", "Iterative BFS."],
  [417, "Pacific Atlantic Water Flow", "pacific-atlantic-water-flow", "M", "Graphs",
    "Water flows to equal or lower neighbours.", "Return cells reaching both oceans.",
    "Reverse the flow: start from the oceans.", "Intersect the two reachable sets.",
    "DFS uphill from Pacific borders and from Atlantic borders; intersect.",
    `def pacificAtlantic(h):
    R, C = len(h), len(h[0])
    def go(starts):
        seen, st = set(starts), list(starts)
        while st:
            r, c = st.pop()
            for nr, nc in ((r+1,c),(r-1,c),(r,c+1),(r,c-1)):
                if 0 <= nr < R and 0 <= nc < C and (nr, nc) not in seen and h[nr][nc] >= h[r][c]:
                    seen.add((nr, nc)); st.append((nr, nc))
        return seen
    pac = go([(0, c) for c in range(C)] + [(r, 0) for r in range(R)])
    atl = go([(R-1, c) for c in range(C)] + [(r, C-1) for r in range(R)])
    return [list(x) for x in pac & atl]`,
    "O(R*C)", "O(R*C)", "Searching from every cell.", "Multi-source BFS."],
  [994, "Rotting Oranges", "rotting-oranges", "M", "Graphs",
    "0 empty, 1 fresh, 2 rotten.", "[[2,1,1],[1,1,0],[0,1,1]] -> 4",
    "Spread happens simultaneously: BFS by levels.", "Multi-source BFS from all rotten.",
    "Queue all rotten; BFS minute by minute; if fresh remain return -1.",
    `from collections import deque
def orangesRotting(g):
    R, C = len(g), len(g[0])
    q = deque((r, c) for r in range(R) for c in range(C) if g[r][c] == 2)
    fresh = sum(v == 1 for row in g for v in row)
    t = 0
    while q and fresh:
        t += 1
        for _ in range(len(q)):
            r, c = q.popleft()
            for nr, nc in ((r+1,c),(r-1,c),(r,c+1),(r,c-1)):
                if 0 <= nr < R and 0 <= nc < C and g[nr][nc] == 1:
                    g[nr][nc] = 2; fresh -= 1; q.append((nr, nc))
    return -1 if fresh else t`,
    "O(R*C)", "O(R*C)", "Counting a minute for the last empty level.", "Walls and gates."],
  [130, "Surrounded Regions", "surrounded-regions", "M", "Graphs",
    "Flip enclosed 'O' to 'X'.", "Region touching the border stays.",
    "Which O's are safe? Those connected to the border.", "Mark safe from the border then flip the rest.",
    "DFS from border O's marking '#'; flip remaining O->X and '#'->O.",
    `def solve(board):
    R, C = len(board), len(board[0])
    def dfs(r, c):
        if not (0 <= r < R and 0 <= c < C) or board[r][c] != 'O': return
        board[r][c] = '#'
        dfs(r+1, c); dfs(r-1, c); dfs(r, c+1); dfs(r, c-1)
    for r in range(R):
        for c in range(C):
            if (r in (0, R-1) or c in (0, C-1)) and board[r][c] == 'O': dfs(r, c)
    for r in range(R):
        for c in range(C):
            board[r][c] = 'O' if board[r][c] == '#' else 'X'`,
    "O(R*C)", "O(R*C)", "Flipping interior before marking border.", "Union-find with a dummy node."],
  [127, "Word Ladder", "word-ladder", "H", "Graphs",
    "Change one letter at a time through a word list.", "hit->cog with [hot,dot,dog,lot,log,cog] -> 5",
    "Shortest path in an implicit graph: BFS.", "Generate neighbours by replacing each letter.",
    "BFS from beginWord, trying 26 replacements per position against a set.",
    `from collections import deque
def ladderLength(begin, end, wordList):
    words = set(wordList)
    if end not in words: return 0
    q, steps = deque([begin]), 1
    while q:
        for _ in range(len(q)):
            w = q.popleft()
            if w == end: return steps
            for i in range(len(w)):
                for c in 'abcdefghijklmnopqrstuvwxyz':
                    n = w[:i] + c + w[i+1:]
                    if n in words: words.remove(n); q.append(n)
        steps += 1
    return 0`,
    "O(N * L^2 * 26)", "O(N * L)", "Not removing visited words; end not in list.", "Bidirectional BFS."],
  [743, "Network Delay Time", "network-delay-time", "M", "Graphs",
    "Directed weighted edges (u,v,w).", "times=[[2,1,1],[2,3,1],[3,4,1]], n=4, k=2 -> 2",
    "Shortest paths from k to all nodes.", "Dijkstra with a min-heap.",
    "Dijkstra; answer is the max distance, or -1 if some node is unreachable.",
    `import heapq
from collections import defaultdict
def networkDelayTime(times, n, k):
    g = defaultdict(list)
    for u, v, w in times: g[u].append((v, w))
    dist, h = {}, [(0, k)]
    while h:
        d, u = heapq.heappop(h)
        if u in dist: continue
        dist[u] = d
        for v, w in g[u]:
            if v not in dist: heapq.heappush(h, (d + w, v))
    return max(dist.values()) if len(dist) == n else -1`,
    "O(E log V)", "O(V+E)", "Using BFS on weighted edges; negative weights.", "Bellman-Ford for negative edges."],
  [787, "Cheapest Flights Within K Stops", "cheapest-flights-within-k-stops", "M", "Graphs",
    "At most k stops.", "n=4, flights..., src=0,dst=3,k=1 -> 700",
    "Bound on edges used: Bellman-Ford k+1 rounds.", "Use a copy of distances each round.",
    "Bellman-Ford limited to k+1 relaxations using the previous round's distances.",
    `def findCheapestPrice(n, flights, src, dst, k):
    d = [float('inf')] * n
    d[src] = 0
    for _ in range(k + 1):
        nd = d[:]
        for u, v, w in flights:
            if d[u] + w < nd[v]: nd[v] = d[u] + w
        d = nd
    return -1 if d[dst] == float('inf') else d[dst]`,
    "O(k * E)", "O(n)", "Relaxing in place (uses more than k edges).", "Dijkstra with state (node, stops)."],
  [1584, "Min Cost to Connect All Points", "min-cost-to-connect-all-points", "M", "Graphs",
    "Manhattan distance; complete graph.", "[[0,0],[2,2],[3,10],[5,2],[7,0]] -> 20",
    "Minimum spanning tree.", "Prim's with a heap, or Kruskal with union-find.",
    "Prim's on the dense graph: repeatedly add the closest unvisited point.",
    `import heapq
def minCostConnectPoints(p):
    n, seen, h, cost = len(p), set(), [(0, 0)], 0
    while len(seen) < n:
        d, i = heapq.heappop(h)
        if i in seen: continue
        seen.add(i); cost += d
        for j in range(n):
            if j not in seen:
                heapq.heappush(h, (abs(p[i][0]-p[j][0]) + abs(p[i][1]-p[j][1]), j))
    return cost`,
    "O(n^2 log n)", "O(n^2)", "Counting edges to already-seen nodes.", "O(n^2) Prim without a heap."],
  [778, "Swim in Rising Water", "swim-in-rising-water", "H", "Graphs",
    "Grid of elevations.", "[[0,2],[1,3]] -> 3",
    "Minimise the maximum elevation on the path.", "Dijkstra where cost = max along path.",
    "Heap of (maxSoFar, r, c); pop and expand neighbours with max(cost, height).",
    `import heapq
def swimInWater(g):
    n = len(g)
    h, seen = [(g[0][0], 0, 0)], {(0, 0)}
    while h:
        t, r, c = heapq.heappop(h)
        if (r, c) == (n-1, n-1): return t
        for nr, nc in ((r+1,c),(r-1,c),(r,c+1),(r,c-1)):
            if 0 <= nr < n and 0 <= nc < n and (nr, nc) not in seen:
                seen.add((nr, nc)); heapq.heappush(h, (max(t, g[nr][nc]), nr, nc))`,
    "O(n^2 log n)", "O(n^2)", "Summing instead of max.", "Binary search + BFS."],

  // ---------- Topological Sort ----------
  [207, "Course Schedule", "course-schedule", "M", "Topological Sort",
    "prerequisites [a,b]: b before a.", "n=2, [[1,0]] -> true",
    "Is there a cycle in the dependency graph?", "Kahn's algorithm: process zero in-degree nodes.",
    "BFS topological sort; possible iff all nodes get processed.",
    `from collections import deque, defaultdict
def canFinish(n, pre):
    g, indeg = defaultdict(list), [0] * n
    for a, b in pre: g[b].append(a); indeg[a] += 1
    q = deque(i for i in range(n) if indeg[i] == 0)
    done = 0
    while q:
        u = q.popleft(); done += 1
        for v in g[u]:
            indeg[v] -= 1
            if indeg[v] == 0: q.append(v)
    return done == n`,
    "O(V+E)", "O(V+E)", "Edge direction reversed.", "Return an ordering (LC 210)."],
  [210, "Course Schedule II", "course-schedule-ii", "M", "Topological Sort",
    "Return any valid order.", "n=4, [[1,0],[2,0],[3,1],[3,2]] -> [0,1,2,3]",
    "Same as Course Schedule but record order.", "Empty list on a cycle.",
    "Kahn's algorithm, append nodes as popped; if fewer than n return [].",
    `from collections import deque, defaultdict
def findOrder(n, pre):
    g, indeg = defaultdict(list), [0] * n
    for a, b in pre: g[b].append(a); indeg[a] += 1
    q = deque(i for i in range(n) if indeg[i] == 0)
    order = []
    while q:
        u = q.popleft(); order.append(u)
        for v in g[u]:
            indeg[v] -= 1
            if indeg[v] == 0: q.append(v)
    return order if len(order) == n else []`,
    "O(V+E)", "O(V+E)", "Not detecting cycles.", "Lexicographically smallest order (heap)."],
  [269, "Alien Dictionary", "alien-dictionary", "H", "Topological Sort",
    "Words sorted in an unknown alphabet.", "['wrt','wrf','er','ett','rftt'] -> 'wertf'",
    "Adjacent words give ordering edges between letters.", "Beware prefix invalid case ('abc' before 'ab').",
    "Build graph from first differing letters; topological sort; detect cycle.",
    `from collections import deque
def alienOrder(words):
    adj = {c: set() for w in words for c in w}
    for a, b in zip(words, words[1:]):
        for x, y in zip(a, b):
            if x != y:
                adj[x].add(y); break
        else:
            if len(a) > len(b): return ""
    indeg = {c: 0 for c in adj}
    for u in adj:
        for v in adj[u]: indeg[v] += 1
    q = deque(c for c in adj if indeg[c] == 0)
    out = []
    while q:
        u = q.popleft(); out.append(u)
        for v in adj[u]:
            indeg[v] -= 1
            if indeg[v] == 0: q.append(v)
    return "".join(out) if len(out) == len(adj) else ""`,
    "O(C) total chars", "O(1) alphabet", "Prefix case; duplicate edges inflating indegree.", "Multiple valid orders."],
  [802, "Find Eventual Safe States", "find-eventual-safe-states", "M", "Topological Sort",
    "Directed graph.", "[[1,2],[2,3],[5],[0],[5],[],[]] -> [2,4,5,6]",
    "Safe nodes cannot reach a cycle.", "Reverse the graph and run Kahn's from terminal nodes.",
    "Reverse edges; BFS from nodes with outdegree 0; collect all processed, sorted.",
    `from collections import deque
def eventualSafeNodes(graph):
    n = len(graph)
    rev, out = [[] for _ in range(n)], [len(g) for g in graph]
    for u, nb in enumerate(graph):
        for v in nb: rev[v].append(u)
    q = deque(i for i in range(n) if out[i] == 0)
    safe = []
    while q:
        u = q.popleft(); safe.append(u)
        for p in rev[u]:
            out[p] -= 1
            if out[p] == 0: q.append(p)
    return sorted(safe)`,
    "O(V+E)", "O(V+E)", "Not reversing the graph.", "Use 3-colour DFS."],

  // ---------- Dynamic Programming ----------
  [70, "Climbing Stairs", "climbing-stairs", "E", "Dynamic Programming",
    "1 <= n <= 45.", "n=3 -> 3",
    "Ways(n) depends on the last 1 or 2 steps.", "That is Fibonacci.",
    "dp[i] = dp[i-1] + dp[i-2]; keep two variables.",
    `def climbStairs(n):
    a, b = 1, 1
    for _ in range(n - 1): a, b = b, a + b
    return b`,
    "O(n)", "O(1)", "Off-by-one on base cases.", "Allow steps from a set K."],
  [746, "Min Cost Climbing Stairs", "min-cost-climbing-stairs", "E", "Dynamic Programming",
    "Start at index 0 or 1.", "[10,15,20] -> 15",
    "Cost to reach step i comes from i-1 or i-2.", "Top is beyond the last index.",
    "Roll two variables: dp[i] = cost[i] + min(dp[i-1], dp[i-2]); answer min of last two.",
    `def minCostClimbingStairs(cost):
    a, b = cost[0], cost[1]
    for x in cost[2:]: a, b = b, x + min(a, b)
    return min(a, b)`,
    "O(n)", "O(1)", "Forgetting you can finish from the second-to-last step.", "Return the path."],
  [198, "House Robber", "house-robber", "M", "Dynamic Programming",
    "No two adjacent houses.", "[2,7,9,3,1] -> 12",
    "At each house: rob (skip previous) or skip.", "dp[i] = max(dp[i-1], dp[i-2] + nums[i]).",
    "Rolling variables.",
    `def rob(nums):
    a = b = 0
    for x in nums: a, b = b, max(b, a + x)
    return b`,
    "O(n)", "O(1)", "Greedy picking larger of odd/even.", "House Robber II circular."],
  [213, "House Robber II", "house-robber-ii", "M", "Dynamic Programming",
    "Houses in a circle.", "[2,3,2] -> 3",
    "First and last are adjacent.", "Run House Robber twice excluding first or last.",
    "max(rob(nums[1:]), rob(nums[:-1])), handling n=1.",
    `def rob(nums):
    def line(a):
        x = y = 0
        for v in a: x, y = y, max(y, x + v)
        return y
    return max(nums[0], line(nums[1:]), line(nums[:-1]))`,
    "O(n)", "O(1)", "n=1 edge case.", "Tree version (LC 337)."],
  [5, "Longest Palindromic Substring", "longest-palindromic-substring", "M", "Dynamic Programming",
    "1 <= n <= 1000.", "'babad' -> 'bab'",
    "Every palindrome has a center.", "Expand around each of 2n-1 centers.",
    "Expand around centers for odd and even lengths; track best.",
    `def longestPalindrome(s):
    best = ""
    for i in range(len(s)):
        for l, r in ((i, i), (i, i + 1)):
            while l >= 0 and r < len(s) and s[l] == s[r]: l -= 1; r += 1
            if r - l - 1 > len(best): best = s[l + 1:r]
    return best`,
    "O(n^2)", "O(1)", "Forgetting even-length centers.", "Manacher's algorithm O(n)."],
  [647, "Palindromic Substrings", "palindromic-substrings", "M", "Dynamic Programming",
    "Count all.", "'aaa' -> 6",
    "Same center expansion.", "Count each successful expansion.",
    "Expand around centers adding 1 per valid palindrome.",
    `def countSubstrings(s):
    n = 0
    for i in range(len(s)):
        for l, r in ((i, i), (i, i + 1)):
            while l >= 0 and r < len(s) and s[l] == s[r]: n += 1; l -= 1; r += 1
    return n`,
    "O(n^2)", "O(1)", "Counting distinct instead of positions.", "Manacher."],
  [91, "Decode Ways", "decode-ways", "M", "Dynamic Programming",
    "'1'->A ... '26'->Z.", "'226' -> 3",
    "dp over prefixes: last 1 or 2 digits.", "'0' is only valid in '10' or '20'.",
    "dp[i] = (s[i-1]!='0')*dp[i-1] + (10<=int(s[i-2:i])<=26)*dp[i-2].",
    `def numDecodings(s):
    a, b = 1, 1 if s[0] != '0' else 0
    for i in range(2, len(s) + 1):
        c = 0
        if s[i-1] != '0': c += b
        if 10 <= int(s[i-2:i]) <= 26: c += a
        a, b = b, c
    return b`,
    "O(n)", "O(1)", "Zeros.", "Decode with '*' wildcards (LC 639)."],
  [322, "Coin Change", "coin-change", "M", "Dynamic Programming",
    "Minimum coins; -1 if impossible.", "coins=[1,2,5], 11 -> 3",
    "Greedy fails; DP over amounts.", "dp[a] = 1 + min(dp[a-c]).",
    "Bottom-up unbounded knapsack.",
    `def coinChange(coins, amount):
    dp = [0] + [float('inf')] * amount
    for a in range(1, amount + 1):
        for c in coins:
            if c <= a: dp[a] = min(dp[a], dp[a - c] + 1)
    return -1 if dp[amount] == float('inf') else dp[amount]`,
    "O(amount * coins)", "O(amount)", "Greedy largest-first; returning inf.", "Count the number of ways (LC 518)."],
  [152, "Maximum Product Subarray", "maximum-product-subarray", "M", "Dynamic Programming",
    "Negatives flip sign.", "[2,3,-2,4] -> 6",
    "Track both max and min ending here.", "A negative turns min into max.",
    "Maintain cur max/min; swap on negative.",
    `def maxProduct(nums):
    hi = lo = best = nums[0]
    for x in nums[1:]:
        cands = (x, hi * x, lo * x)
        hi, lo = max(cands), min(cands)
        best = max(best, hi)
    return best`,
    "O(n)", "O(1)", "Tracking only the max.", "Zeros handling."],
  [139, "Word Break", "word-break", "M", "Dynamic Programming",
    "Dictionary reuse allowed.", "'leetcode', ['leet','code'] -> true",
    "dp[i] = can prefix i be segmented.", "Try each word ending at i.",
    "dp over prefix length checking s[j:i] in set for any dp[j].",
    `def wordBreak(s, wordDict):
    words = set(wordDict)
    dp = [True] + [False] * len(s)
    for i in range(1, len(s) + 1):
        dp[i] = any(dp[j] and s[j:i] in words for j in range(i))
    return dp[-1]`,
    "O(n^2)", "O(n)", "Greedy longest match.", "Return all sentences (LC 140)."],
  [300, "Longest Increasing Subsequence", "longest-increasing-subsequence", "M", "Dynamic Programming",
    "Strictly increasing.", "[10,9,2,5,3,7,101,18] -> 4",
    "O(n^2) dp is fine to start.", "Patience sorting with binary search gives O(n log n).",
    "Maintain tails[k] = smallest tail of an increasing subsequence of length k+1; bisect_left each x.",
    `import bisect
def lengthOfLIS(nums):
    t = []
    for x in nums:
        i = bisect.bisect_left(t, x)
        if i == len(t): t.append(x)
        else: t[i] = x
    return len(t)`,
    "O(n log n)", "O(n)", "bisect_right allows equal elements.", "Count the number of LIS."],
  [416, "Partition Equal Subset Sum", "partition-equal-subset-sum", "M", "Dynamic Programming",
    "Positive ints.", "[1,5,11,5] -> true",
    "Target is sum/2; odd sum fails.", "0/1 knapsack boolean.",
    "Set of reachable sums, or boolean dp iterated downward.",
    `def canPartition(nums):
    s = sum(nums)
    if s % 2: return False
    t = s // 2
    dp = [True] + [False] * t
    for x in nums:
        for j in range(t, x - 1, -1):
            dp[j] = dp[j] or dp[j - x]
    return dp[t]`,
    "O(n * sum)", "O(sum)", "Iterating upward (reuses items).", "Bitset optimisation."],
  [62, "Unique Paths", "unique-paths", "M", "Dynamic Programming",
    "Grid m x n, moves right/down.", "m=3,n=7 -> 28",
    "Paths to a cell = from above + from left.", "Single row suffices.",
    "dp row where dp[j] += dp[j-1].",
    `def uniquePaths(m, n):
    dp = [1] * n
    for _ in range(m - 1):
        for j in range(1, n): dp[j] += dp[j - 1]
    return dp[-1]`,
    "O(mn)", "O(n)", "Wrong base row.", "With obstacles (LC 63); combinatorial closed form."],
  [1143, "Longest Common Subsequence", "longest-common-subsequence", "M", "Dynamic Programming",
    "Two strings.", "'abcde','ace' -> 3",
    "dp[i][j] over prefixes.", "Match: diagonal + 1; else max of up/left.",
    "2D table, optionally rolling rows.",
    `def longestCommonSubsequence(a, b):
    dp = [[0] * (len(b) + 1) for _ in range(len(a) + 1)]
    for i in range(1, len(a) + 1):
        for j in range(1, len(b) + 1):
            dp[i][j] = dp[i-1][j-1] + 1 if a[i-1] == b[j-1] else max(dp[i-1][j], dp[i][j-1])
    return dp[-1][-1]`,
    "O(mn)", "O(mn)", "Confusing with substring.", "Reconstruct the sequence."],
  [72, "Edit Distance", "edit-distance", "H", "Dynamic Programming",
    "Insert, delete, replace.", "'horse','ros' -> 3",
    "dp[i][j] = cost to convert prefixes.", "Match: copy diagonal; else 1 + min(insert, delete, replace).",
    "2D table with base rows/cols as i and j.",
    `def minDistance(a, b):
    m, n = len(a), len(b)
    dp = [[0] * (n + 1) for _ in range(m + 1)]
    for i in range(m + 1): dp[i][0] = i
    for j in range(n + 1): dp[0][j] = j
    for i in range(1, m + 1):
        for j in range(1, n + 1):
            if a[i-1] == b[j-1]: dp[i][j] = dp[i-1][j-1]
            else: dp[i][j] = 1 + min(dp[i-1][j], dp[i][j-1], dp[i-1][j-1])
    return dp[m][n]`,
    "O(mn)", "O(mn)", "Mixing which op is which cell.", "Space-optimize to O(min(m,n))."],
  [309, "Best Time to Buy and Sell Stock with Cooldown", "best-time-to-buy-and-sell-stock-with-cooldown", "M", "Dynamic Programming",
    "Cooldown 1 day after sell.", "[1,2,3,0,2] -> 3",
    "State machine: hold, sold, rest.", "Transitions only from the previous day.",
    "hold = max(hold, rest - p); sold = hold_prev + p; rest = max(rest, sold_prev).",
    `def maxProfit(prices):
    hold, sold, rest = float('-inf'), 0, 0
    for p in prices:
        hold, sold, rest = max(hold, rest - p), hold + p, max(rest, sold)
    return max(sold, rest)`,
    "O(n)", "O(1)", "Using updated values within the same day.", "With transaction fee."],
  [494, "Target Sum", "target-sum", "M", "Dynamic Programming",
    "Assign + or - to each number.", "[1,1,1,1,1], 3 -> 5",
    "Reduces to a subset-sum count.", "Or DP with a map of sum -> ways.",
    "Dictionary DP over reachable sums per element.",
    `from collections import defaultdict
def findTargetSumWays(nums, target):
    dp = {0: 1}
    for x in nums:
        nd = defaultdict(int)
        for s, c in dp.items():
            nd[s + x] += c; nd[s - x] += c
        dp = nd
    return dp.get(target, 0)`,
    "O(n * range)", "O(range)", "Overwriting the map in place.", "Subset-sum transformation."],
  [312, "Burst Balloons", "burst-balloons", "H", "Dynamic Programming",
    "Burst gives left*mid*right.", "[3,1,5,8] -> 167",
    "Think about the LAST balloon burst in a range.", "Interval DP with padded 1s.",
    "dp[l][r] = max over k of dp[l][k-1] + nums[l-1]*nums[k]*nums[r+1] + dp[k+1][r].",
    `def maxCoins(nums):
    a = [1] + nums + [1]
    n = len(a)
    dp = [[0] * n for _ in range(n)]
    for length in range(2, n):
        for l in range(n - length):
            r = l + length
            for k in range(l + 1, r):
                dp[l][r] = max(dp[l][r], dp[l][k] + a[l] * a[k] * a[r] + dp[k][r])
    return dp[0][n - 1]`,
    "O(n^3)", "O(n^2)", "Choosing the first burst (subproblems become dependent).", "Related: matrix chain multiplication."],
  [10, "Regular Expression Matching", "regular-expression-matching", "H", "Dynamic Programming",
    "Supports '.' and '*'.", "'aa','a*' -> true",
    "dp[i][j] for prefixes.", "'*' means zero of previous or one more match.",
    "Top-down memo: if next pattern char is '*', either skip it or consume one matching char.",
    `from functools import lru_cache
def isMatch(s, p):
    @lru_cache(None)
    def m(i, j):
        if j == len(p): return i == len(s)
        first = i < len(s) and p[j] in (s[i], '.')
        if j + 1 < len(p) and p[j + 1] == '*':
            return m(i, j + 2) or (first and m(i + 1, j))
        return first and m(i + 1, j + 1)
    return m(0, 0)`,
    "O(mn)", "O(mn)", "Treating '*' as a standalone char.", "Wildcard matching (LC 44)."],

  // ---------- Tries ----------
  [208, "Implement Trie (Prefix Tree)", "implement-trie-prefix-tree", "M", "Tries",
    "insert, search, startsWith.", "insert('apple'); search('app') false; startsWith('app') true",
    "Each node maps characters to children.", "Mark word ends.",
    "Dict-based nodes plus an end flag.",
    `class Trie:
    def __init__(self): self.root = {}
    def insert(self, w):
        n = self.root
        for c in w: n = n.setdefault(c, {})
        n['$'] = True
    def _find(self, s):
        n = self.root
        for c in s:
            if c not in n: return None
            n = n[c]
        return n
    def search(self, w):
        n = self._find(w); return bool(n and '$' in n)
    def startsWith(self, p): return self._find(p) is not None`,
    "O(L) per op", "O(total chars)", "Treating prefixes as words.", "Delete operation."],
  [211, "Design Add and Search Words Data Structure", "design-add-and-search-words-data-structure", "M", "Tries",
    "'.' matches any letter.", "add 'bad'; search('b.d') true",
    "Trie plus DFS on wildcards.", "On '.', try all children.",
    "Trie insert; search recursively branching on '.'.",
    `class WordDictionary:
    def __init__(self): self.root = {}
    def addWord(self, w):
        n = self.root
        for c in w: n = n.setdefault(c, {})
        n['$'] = True
    def search(self, w):
        def dfs(i, n):
            if i == len(w): return '$' in n
            if w[i] == '.':
                return any(dfs(i + 1, v) for k, v in n.items() if k != '$')
            return w[i] in n and dfs(i + 1, n[w[i]])
        return dfs(0, self.root)`,
    "O(26^L) worst", "O(total chars)", "Iterating the '$' key as a child.", "Support '*' patterns."],
  [212, "Word Search II", "word-search-ii", "H", "Tries",
    "Find all dictionary words in the grid.", "Board and ['oath','pea','eat','rain'] -> ['eat','oath']",
    "Searching each word separately is too slow.", "Build a trie and DFS the grid once, pruning.",
    "Trie of words; DFS from each cell following trie edges; store the word at terminal nodes.",
    `def findWords(board, words):
    root = {}
    for w in words:
        n = root
        for c in w: n = n.setdefault(c, {})
        n['$'] = w
    R, C, res = len(board), len(board[0]), []
    def dfs(r, c, n):
        ch = board[r][c]
        nxt = n.get(ch)
        if not nxt: return
        if '$' in nxt: res.append(nxt.pop('$'))
        board[r][c] = '#'
        for dr, dc in ((1,0),(-1,0),(0,1),(0,-1)):
            nr, nc = r + dr, c + dc
            if 0 <= nr < R and 0 <= nc < C and board[nr][nc] != '#': dfs(nr, nc, nxt)
        board[r][c] = ch
        if not nxt: n.pop(ch)
    for r in range(R):
        for c in range(C): dfs(r, c, root)
    return res`,
    "O(R*C*4^L)", "O(total chars)", "Duplicate results; no pruning of empty branches.", "Board with large dictionary."],

  // ---------- Union-Find ----------
  [547, "Number of Provinces", "number-of-provinces", "M", "Union-Find",
    "Adjacency matrix.", "[[1,1,0],[1,1,0],[0,0,1]] -> 2",
    "Count connected components.", "Union-find with path compression.",
    "Union each connected pair; components = n minus successful unions.",
    `def findCircleNum(M):
    n = len(M); p = list(range(n))
    def find(x):
        while p[x] != x: p[x] = p[p[x]]; x = p[x]
        return x
    comps = n
    for i in range(n):
        for j in range(i + 1, n):
            if M[i][j]:
                a, b = find(i), find(j)
                if a != b: p[a] = b; comps -= 1
    return comps`,
    "O(n^2 alpha)", "O(n)", "Not compressing paths.", "DFS alternative."],
  [684, "Redundant Connection", "redundant-connection", "M", "Union-Find",
    "Tree plus one extra edge.", "[[1,2],[1,3],[2,3]] -> [2,3]",
    "The edge joining two already-connected nodes is redundant.", "Union-find detects it.",
    "Process edges; return the first whose endpoints share a root.",
    `def findRedundantConnection(edges):
    p = list(range(len(edges) + 1))
    def find(x):
        while p[x] != x: p[x] = p[p[x]]; x = p[x]
        return x
    for a, b in edges:
        ra, rb = find(a), find(b)
        if ra == rb: return [a, b]
        p[ra] = rb`,
    "O(n alpha)", "O(n)", "Returning the wrong edge when multiple exist (return last in input).", "Directed version (LC 685)."],
  [323, "Number of Connected Components in an Undirected Graph", "number-of-connected-components-in-an-undirected-graph", "M", "Union-Find",
    "n nodes, edge list.", "n=5, [[0,1],[1,2],[3,4]] -> 2",
    "Start with n components.", "Each successful union reduces by one.",
    "Union-find counting merges.",
    `def countComponents(n, edges):
    p = list(range(n))
    def find(x):
        while p[x] != x: p[x] = p[p[x]]; x = p[x]
        return x
    c = n
    for a, b in edges:
        ra, rb = find(a), find(b)
        if ra != rb: p[ra] = rb; c -= 1
    return c`,
    "O(E alpha)", "O(n)", "Forgetting isolated nodes.", "Online queries."],
  [261, "Graph Valid Tree", "graph-valid-tree", "M", "Union-Find",
    "n nodes, edges.", "n=5, [[0,1],[0,2],[0,3],[1,4]] -> true",
    "A tree has exactly n-1 edges and no cycles.", "Check edge count first.",
    "If len(edges) != n-1 return false; union-find must never find a cycle.",
    `def validTree(n, edges):
    if len(edges) != n - 1: return False
    p = list(range(n))
    def find(x):
        while p[x] != x: p[x] = p[p[x]]; x = p[x]
        return x
    for a, b in edges:
        ra, rb = find(a), find(b)
        if ra == rb: return False
        p[ra] = rb
    return True`,
    "O(n alpha)", "O(n)", "Only checking for no cycles (disconnected forests pass).", "Directed trees."],
  [721, "Accounts Merge", "accounts-merge", "M", "Union-Find",
    "Same email => same person.", "Merge accounts sharing emails.",
    "Union accounts that share an email.", "Map email to first account owning it.",
    "Union by email ownership, then group emails by root and sort.",
    `from collections import defaultdict
def accountsMerge(accounts):
    p = list(range(len(accounts)))
    def find(x):
        while p[x] != x: p[x] = p[p[x]]; x = p[x]
        return x
    owner = {}
    for i, acc in enumerate(accounts):
        for e in acc[1:]:
            if e in owner: p[find(i)] = find(owner[e])
            else: owner[e] = i
    g = defaultdict(list)
    for e, i in owner.items(): g[find(i)].append(e)
    return [[accounts[i][0]] + sorted(es) for i, es in g.items()]`,
    "O(N log N)", "O(N)", "Merging by name (names can collide).", "Streaming accounts."],
];

export const DSA_PROBLEMS: DsaProblem[] = rows
  .map((r) => ({
    id: r[2], num: r[0], title: r[1], source: `https://leetcode.com/problems/${r[2]}/`,
    difficulty: D[r[3]], pattern: r[4], constraints: r[5], example: r[6], hint1: r[7], hint2: r[8],
    approach: r[9], python: r[10], time: r[11], space: r[12], mistakes: r[13], followUp: r[14],
  }));

export const DSA_TOTAL = DSA_PROBLEMS.length;
